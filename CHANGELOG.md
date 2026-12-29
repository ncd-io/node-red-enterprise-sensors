# Changelog

Notable changes to `@ncd-io/node-red-enterprise-sensors`. Newest first.

## v2.2.1

### Added
- **Type 138 - Wireless Radar Level Sensor.** Reports `distance` and `real_time_distance`. Network ID,
  destination address, node ID, sampling interval (default 600 seconds) and Sensor Bootup Time are configured
  through SYNC (Wireless Device Node or API Configuration Node). Sensor Bootup Time is the number of seconds
  the sensor waits after powering the radar before it takes a reading (default 15, range 0 - 255).
- **Type 102 (Strain Gauge): SYNC configuration.** Type 102 now has its own sensor definition with a
  configuration map, so Network ID, Destination Address, Node ID, Sampling Interval, Output Data Rate and
  Sampling Duration can be read and written through SYNC.
- **Type 102: `total_samples`, `confidence` and `status` in `sensor_data`.** `total_samples` is the number of
  samples in the capture. `confidence` is the share of the expected packets that arrived, for example
  `100.00%`. `status` (`valid` or `failed`) is reported on firmware 12 and later only.
- **Type 102: incomplete captures are now reported.** If a capture has not completed 60 seconds after its first
  packet, the library sends what it received with
  `error: 'Time Series Data Stream Timeout - incomplete data received'` in `sensor_data`, and `confidence` shows
  how much of the capture arrived. The message carries the same `original` frame details as a completed
  capture, taken from the last packet received. Before, an incomplete capture produced no message.
- **Type 47 (Wireless Tilt Sensor): `report_type` in `sensor_data`** on firmware 4 and later. It is `Regular`
  for a scheduled report and `Interrupt` for a report triggered by a tilt event.
- **Type 127 (Wireless Vibration, Ultrasound and Temperature Sensor): low bias voltage error.** When the sensor
  flags a low bias voltage, the message carries `error: 'Error found, low bias voltage'` in place of readings,
  the same way the existing "Sensor Probe may be unattached" error is reported.
- **Type 542 (Custom LWGY Flow Sensor): flow coefficient and status.**
  - New Set Coefficient setting in the Wireless Device Node (`coefficient_542`, default 889448, range
    0 - 4294967295), with the gateway helper `config_set_coefficient_542`.
  - The FLY configuration report for firmware 2 and later includes `flow_coefficient` in pulses/m3.
  - `sensor_data` includes `status` (`valid` or `invalid`) on firmware 2 and later.
- **Type 115 (One Channel Ultrasound Sensor Gen 4): firmware 5 support.**
  - New settings for firmware 5 and later: Filter Mode (`filter_mode_115`, Level 1, 2 or 3, default Level 1)
    and Deadband (`deadband_115`, 10 - 255 mg, default 20 mg). Both are available in the Wireless Device Node
    and through SYNC.
  - Firmware 5 reports include `status` (`ok`, `data_invalid` or `signal_invalid`) and `kurtosis`.
- **Type 105 (Automatic Luber with Ultrasound, pre-release): `status` in ultrasound reports** on firmware 4
  and later (`ok`, `data_invalid` or `signal_invalid`).

### Changed
- **Type 103 (Custom Wireless Accelerometer Sensor): gyro reports now use the same value types as accelerometer
  reports.** In `sensor_data` for a gyro capture, `probe_type` is `Gyro` (was `gyro`), `odr` is a number in Hz
  (125, 250, 500 or 1000; was `'125Hz'` etc.) and `fsr` is a number in degrees per second (250, 500, 1000 or
  2000; was `'250dps'` etc.). Accelerometer captures already reported `Accel` and numeric `odr` / `fsr`, so the
  two probe types now match. Flows that compare the gyro `probe_type`, `odr` or `fsr` against the old string
  values need updating.
- **Type 47: firmware 4 and later uses a new report layout.** `status` is read from bit 0 of the status byte,
  and Roll and Pitch are read one byte later than before. Firmware 3 and earlier is parsed as before.
- **Type 115: firmware 5 and later reports a different set of values.** There is one report format, so
  `mode` is no longer sent. Voltages are reported in microvolts as `rms_uV`, `peak_uV` and `peak_to_peak_uV`
  (firmware 4 and earlier sends `rms_mV`, `peak_mV` and `peak_to_peak_mV` in millivolts), `rms_adc` is no
  longer sent, and `temperature` can be negative. The dBuV values, `crest_factor_dB` and `freq_1` to `freq_3`
  keep their names. Reports from firmware 4 and earlier are unchanged.
- **Type 115: Vibration Mode, Offset Mode and Filter Cutoff do not apply to firmware 5.** Vibration Mode and
  Offset Mode apply to firmware 4 and earlier, and Filter Cutoff to firmware 3 and 4. The Wireless Device Node
  editor now states this on each setting.
- **Type 102: a capture is sent when its last packet arrives, even if earlier packets were lost.** Check
  `confidence` to tell a complete capture from a partial one. Repeated packets are ignored, and a new first
  packet restarts the capture.

### Fixed
- **Type 103: the FLY configuration report now shows the correct accelerometer sample rate for the ADXL382.**
  ODR settings 2, 3 and 4 report `acc_sample_rate` as 1000Hz, 100Hz and 250Hz (were 2000Hz, 1000Hz and 100Hz,
  the table for an earlier chip). `hpf_cutoff` is calculated from the sample rate, so it is corrected for the
  same settings.
- **A route trace started by another program on the same modem no longer stops Node-RED.** When two programs
  share one modem (for example Node-RED connected through a gateway's serial tee) and the other one ran a route
  trace, the reply reached this library and crashed the Node-RED process. Those replies are now ignored. A
  route trace that completed earlier no longer produces a second, incorrect `route_info` message when another
  program traces the same sensor.
- **`route_trace` now returns its route when the address is given in uppercase.** Before, the trace was sent
  but its reply was not matched, which crashed the Node-RED process. Use of lowercase addresses is unchanged.

## v2.2.0

### Added
- **Type 137 - Wireless Steam Trap Monitor.** Reports inlet and outlet RTD temperatures, ultrasound levels
  (RMS, average, peak, modulation, floor), discharge duty and cycles, the on-device trap state (raw and
  confirmed), shock / vibration, and the per-capture ultrasound profile. RTD settings and the steam trap
  thresholds are configured through SYNC (Wireless Device Node or API Configuration Node). The Wireless Device
  Node can also learn or clear the acoustic baseline. Gateway helpers are available for the app commands
  (`config_set_steam_trap_cfg_137`, `config_set_steam_trap_baseline_137` and the matching getters).
- **Type 105 (Automatic Luber with Ultrasound, pre-release):** Filter Mode setting (`filter_mode`, options 1, 2, 3)
  and `kurtosis` in ultrasound reports.

### Changed
- **Type 105 (pre-release): report and SYNC layout track the current development firmware.** `dispenser_status`
  now reports `powered_off`, `healthy`, `error_undefined` or `lube_empty`.
- **Input Debounce Time for types 33, 125 and 126 is now limited to 10 - 1000 ms** (default 10 ms) and has its
  own row in the Wireless Device Node editor. Before, these types shared the row used by types 35, 123, 132
  and 133, which allows up to 65000 ms. Those four types are unchanged.
- **Wireless Device Node editor: section headings.** Large configuration groups can now carry a highlighted
  heading; the first is "Steam Trap Thresholds" on type 137. No functional change.
- **Sensors go back to sleep after a check-in that needs no configuration changes.** Before this change, a
  sensor stayed awake after a regular SYNC check-in until its awake window ran out, even when there was
  nothing to write. Now the gateway sends the sensor's exit command 100 ms after the check-in. This applies when either:
  - the API Configuration Node controls the sensor, and its desired configs match what the sensor reported; or
  - a Wireless Device Node exists for the sensor and has no configs to write on this check-in. This does not
    depend on Auto Config or On The Fly being enabled.

  The exit command is **not** sent:
  - on manual check-ins (button press), so the sensor stays reachable;
  - for sensors queued for a firmware update;
  - when **Enable Fly Compatibility** is on in the Serial Device (gateway config) node;
  - for sensor types 101, 102, 103 and 202, which stay awake for the RTC broadcast;
  - for sensors with neither an API Configuration Node entry nor a Wireless Device Node.

  Each of these check-ins now also produces a `sync_end` message, which is expected.

  **If your flow sends its own commands to a sensor right after it checks in**, those commands may now arrive
  after the sensor has gone back to sleep and time out. To keep the old behaviour, enable **Enable Fly
  Compatibility** in the Serial Device node.

### Fixed
- Wireless Device Node: after a SYNC configuration write, the exit and reboot commands now go out on the same
  modem as the write (`config_gateway`). Before, they went out on the data modem, so they were sent through
  the wrong modem whenever "Serial Device for Config" pointed at a different modem.
