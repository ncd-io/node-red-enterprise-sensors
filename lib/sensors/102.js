const { toMac, signInt, msbLsb } = require('../utils');

// --- 1. DEFINE LOCAL FUNCTIONS ---
// These are defined as local variables so they can call each other easily.
module.exports = (globalDevices, emitter) => {

	const clear_globalDevices_stream = (deviceAddr) => {
		if (Object.hasOwn(globalDevices, deviceAddr)) {
			if (Object.hasOwn(globalDevices[deviceAddr], 'packet_stream_timeout')) {
				clearTimeout(globalDevices[deviceAddr].packet_stream_timeout);
			}
			delete globalDevices[deviceAddr];
		}
	};

	const init_globalDevices_stream = (deviceAddr, payload, expected_packets, parsed) => {
		let odr = payload[8];
		let hour = payload[9];
		let minute = payload[10];
		let device_temp = signInt((msbLsb(payload[11], payload[12])), 16)/100;
		let probe_temp = signInt((msbLsb(payload[13], payload[14])), 16)/100;

		globalDevices[deviceAddr] = {
			data: {},
			odr: odr,
			hour: hour,
			minute: minute,
			device_temp: device_temp,
			probe_temp: probe_temp,
			expected_packets: expected_packets
		};
		// Firmware 12+ include status bit in payload[7] & 2 and possibly an always on bit in & 1.
		if(Object.hasOwn(parsed, 'firmware') && parsed.firmware > 11){
			globalDevices[deviceAddr].status = payload[7] & 0x02 ? 'failed' : 'valid';
		}
		globalDevices[deviceAddr].packet_stream_timeout = setTimeout(() => {
			// Calling sibling function directly
			parsed.sensor_data = concat_data(deviceAddr);
			parsed.raw_packets = parsed.sensor_data.raw_packets;
			parsed.raw_data = parsed.sensor_data.raw_data;
			delete parsed.sensor_data.raw_packets;
			delete parsed.sensor_data.raw_data;
			parsed.sensor_data.error = 'Time Series Data Stream Timeout - incomplete data received';
			// The gateway adds these to a message it returns from parse; a timeout does not pass through it.
			parsed.type = 'sensor_data';
			parsed.addr = deviceAddr;
			// Frame of the last packet received, the same one a completed stream reports.
			if (globalDevices[deviceAddr].last_frame) {
				parsed.original = globalDevices[deviceAddr].last_frame;
			}
			// left out as it doesn't indicate the time the packet was received and there's already a msg.time
			// parsed.received = Date.now();

			emitter.emit('sensor_data', parsed);
			emitter.emit('sensor_data-102', parsed);
			emitter.emit('sensor_data' + '-' + deviceAddr, parsed);
		}, 60000);
	};

	const concat_data = (deviceAddr) => {
		var raw_data = new Array();
		for (const packet in globalDevices[deviceAddr].data) {
			raw_data = raw_data.concat(globalDevices[deviceAddr].data[packet]);
		}
		var label = 0;
		var fft_concat = {};
		var increment = 2;
		var odr_value = 0;

		switch (globalDevices[deviceAddr].odr) {
			case 6: odr_value = 50; break;
			case 7: odr_value = 100; break;
			case 8: odr_value = 200; break;
			case 9: odr_value = 400; break;
			case 10: odr_value = 800; break;
			case 11: odr_value = 1600; break;
			default: odr_value = 0;
		}

		for (var i = 0; i < raw_data.length; i += increment) {
			label++;
			fft_concat[label] = {'v': parseFloat((signInt(((raw_data[i]<<8)+(raw_data[i+1])), 16)*.00322).toFixed(5))};
		}

		var concat_obj = {
			time_id: globalDevices[deviceAddr].hour + ':' + globalDevices[deviceAddr].minute,
			mac_address: deviceAddr,
			odr: odr_value,
			device_temp: globalDevices[deviceAddr].device_temp,
			probe_temp: globalDevices[deviceAddr].probe_temp,
			total_samples: label,
			confidence: ((Object.keys(globalDevices[deviceAddr].data).length / globalDevices[deviceAddr].expected_packets) * 100).toFixed(2) + '%',
			data: fft_concat,
			raw_packets: globalDevices[deviceAddr].data,
			raw_data: raw_data
		};
		if(Object.hasOwn(globalDevices[deviceAddr], 'status')){
			concat_obj.status = globalDevices[deviceAddr].status;
		}
		return concat_obj;
	};

	const get_write_buffer_size = (firmware) => {
		return 13;
	};

	const get_config_map = (firmware) => {
		console.log('Generating sync map for firmware version', firmware);

		return {
			"core_version": {
				"read_index": 3,
				"descriptions": {
					"title": "Core Version",
					"main_caption": "The version of the core communication stack."
				},
				"validator": {
					"type": "uint8"
				},
				"tags": [
					"system"
				]
			},
			"firmware_version": {
				"read_index": 4,
				"descriptions": {
					"title": "Firmware Version",
					"main_caption": "The application-specific firmware version."
				},
				"validator": {
					"type": "uint8"
				},
				"tags": [
					"system"
				]
			},
			"sensor_type": {
				"read_index": 5,
				"descriptions": {
					"title": "Sensor Type",
					"main_caption": "The hardware identifier for the specific sensor model."
				},
				"validator": {
					"type": "uint16be"
				},
				"tags": [
					"system"
				]
			},
			"tx_lifetime_counter": {
				"read_index": 7,
				"descriptions": {
					"title": "Transmission Lifetime Counter",
					"main_caption": "Total number of transmissions since the device was manufactured."
				},
				"validator": {
					"type": "uint32be"
				},
				"tags": [
					"diagnostics"
				]
			},
			"hardware_id": {
				"read_index": 11,
				"length": 3,
				"descriptions": {
					"title": "Hardware ID",
					"main_caption": "A unique 3-byte hardware identifier."
				},
				"validator": {
					"type": "buffer"
				},
				"tags": [
					"system"
				]
			},
			"network_id": {
				"read_index": 14,
				"write_index": 3,
				"length": 2,
				"descriptions": {
					"title": "Network ID",
					"main_caption": ""
				},
				"default_value": "7fff",
				"validator": {
					"type": "hex",
					"length": 4
				},
				"html_id": "pan_id",
				"tags": [
					"communications"
				]
			},
			"destination_address": {
				"read_index": 16,
				"write_index": 5,
				"length": 4,
				"descriptions": {
					"title": "Destination Address",
					"main_caption": ""
				},
				"default_value": "0000ffff",
				"validator": {
					"type": "mac",
					"length": 8
				},
				"html_id": "destination",
				"tags": [
					"communications"
				]
			},
			"node_id": {
				"read_index": 20,
				"write_index": 9,
				"descriptions": {
					"title": "Node ID",
					"main_caption": ""
				},
				"default_value": "0",
				"validator": {
					"type": "uint8",
					"min": 0,
					"max": 255,
					"generated": true
				},
				"html_id": "node_id",
				"tags": [
					"generic"
				]
			},
			"sampling_interval": {
				"read_index": 21,
				"write_index": 10,
				"descriptions": {
					"title": "Sampling Interval",
					"main_caption": ""
				},
				"default_value": 2,
				"validator": {
					"type": "uint8",
					"min": 0,
					"max": 10
				},
				"options": {
					"0": "5 Minutes",
					"1": "10 Minutes",
					"2": "15 Minutes",
					"3": "20 Minutes",
					"4": "30 Minutes",
					"5": "60 Minutes",
					"6": "120 Minutes",
					"7": "180 Minutes"
				},
				"html_id": "sampling_interval_101"
			},
			"odr": {
				"read_index": 22,
				"write_index": 11,
				"descriptions": {
					"title": "Output Data Rate",
					"main_caption": ""
				},
				"default_value": 11,
				"validator": {
					"type": "uint8",
					"min": 6,
					"max": 11
				},
				"options": {
					"6": "50Hz",
					"7": "100Hz",
					"8": "200Hz",
					"9": "400Hz",
					"10": "800Hz",
					"11": "1600Hz"
				},
				"html_id": "output_data_rate_101"
			},
			"sampling_duration": {
				"read_index": 23,
				"write_index": 12,
				"descriptions": {
					"title": "Set Sampling Duration",
					"main_caption": "",
				},
				"default_value": 1,
				"validator": {
					"type": "uint8",
					"min": 1,
					"max": 255
				},
				"converter": {
					"units": "seconds"
				},
				"html_id": "sampling_duration_101"
			}
		};
	};

	const sync_parse = (rep_buffer) => {
		let response = {
			'human_readable': {},
			'machine_values': {}
		};

		// Get the map based on the sensor type byte
		const sync_map = get_config_map(rep_buffer[4]);

		for (const [key, config] of Object.entries(sync_map)) {
			// Destructure 'type' from inside 'validator' and rename 'read_index' to 'idx'
			const { read_index: idx, length, validator: { type } = {}, converter, options } = config;

			// If for some reason a config doesn't have a validator/type, skip it
			if (!type) continue;

			switch (type) {
				case 'uint8':
					response.machine_values[key] = rep_buffer[idx];
					break;
				case 'uint16be':
					response.machine_values[key] = rep_buffer.readUInt16BE(idx);
					break;
				case 'uint32be':
					response.machine_values[key] = rep_buffer.readUInt32BE(idx);
					break;
				case 'buffer':
					response.machine_values[key] = rep_buffer.subarray(idx, idx + length);
					break;
				case 'hex':
					response.machine_values[key] = rep_buffer.subarray(idx, idx + length).toString('hex');
					break;
				case 'mac':
					response.machine_values[key] = rep_buffer.subarray(idx, idx + length).toString('hex');
					break;
			}
			let human_value = response.machine_values[key];
			if (options && options[response.machine_values[key]]) {
				human_value = options[response.machine_values[key]];
			} else {
				if (converter && converter.multiplier) {
					human_value = human_value * converter.multiplier;
				}
				if (converter && converter.units) {
					human_value = human_value + converter.units;
				}
			}
			response.human_readable[key] = human_value;
		}
		if (Object.hasOwn(response.machine_values, 'destination_address') && response.machine_values.destination_address.toLowerCase() === '00000000') {
			console.log('##############################');
			console.log('#########Dest Override########');
			console.log('##############################');
			response.destination_address = "0000ffff";
		};
		return response;
	};

	const parse = (payload, parsed, mac, frame) => {

		let deviceAddr = mac;
		let expected_packets = payload[15];
		let current_packet = payload[16];
		let sdata_start = 17;

		if (globalDevices.hasOwnProperty(deviceAddr) || expected_packets == 1) {
			if (expected_packets != 1) {
				if (globalDevices[deviceAddr].last_packet_counter == current_packet) {
					console.log('Duplicated message');
					return;
				}
				if (current_packet == 1 || (globalDevices[deviceAddr].last_packet_counter > current_packet)) {
					console.log('Recovering bad packet');
					clear_globalDevices_stream(deviceAddr);
					init_globalDevices_stream(deviceAddr, payload, expected_packets, parsed);
					globalDevices[deviceAddr].last_packet_counter = current_packet;
					globalDevices[deviceAddr].data[current_packet] = payload.slice(sdata_start);
					globalDevices[deviceAddr].last_frame = frame;
					return;
				}
				else {
					globalDevices[deviceAddr].last_packet_counter = current_packet;
					globalDevices[deviceAddr].data[current_packet] = payload.slice(sdata_start);
				}
			}
			else {
				clear_globalDevices_stream(deviceAddr);
				init_globalDevices_stream(deviceAddr, payload, expected_packets, parsed);
				globalDevices[deviceAddr].last_packet_counter = current_packet;
				globalDevices[deviceAddr].data[current_packet] = payload.slice(sdata_start);
			}
		}
		else {
			clear_globalDevices_stream(deviceAddr);
			init_globalDevices_stream(deviceAddr, payload, expected_packets, parsed);
			globalDevices[deviceAddr].last_packet_counter = current_packet;
			globalDevices[deviceAddr].data[current_packet] = payload.slice(sdata_start);
		}
		globalDevices[deviceAddr].last_frame = frame;
		if (current_packet == expected_packets) {
			let sensor_data = concat_data(deviceAddr);
			parsed.raw_packets = sensor_data.raw_packets;
			parsed.raw_data = sensor_data.raw_data;
			delete sensor_data.raw_packets;
			delete sensor_data.raw_data;
			clear_globalDevices_stream(deviceAddr);
			return sensor_data;
		}
		else {
			return;
		}
	};

	// --- 2. EXPORT THE MODULE ---
	// Export the module with all the necessary functions and properties 
	// that need to be called from outside the scrip
	return {
		type: 102,
		name: 'Strain Gauge',
		parse,
		get_write_buffer_size,
		get_config_map,
		sync_parse
	};
};