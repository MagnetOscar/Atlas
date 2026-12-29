# Atlas quota collectors

An optional CA-side collector reads OCI Usage API outbound data for configured VNICs. Run it hourly with an instance principal or a dedicated OCI SDK configuration limited to `RequestSummarizedUsages`. Use the reported billing GB directly and query UTC calendar months. OCI may publish data late. An empty billing result is treated as pending.

A node guard samples RX and TX bytes on its configured physical interface. Run it every minute and at the exact provider reset time. The ledger survives restarts. A missing baseline or a counter discontinuity marks the period partial. An optional seed can carry forward a previously measured total with its corresponding raw counters, recorded at the same instant and in the same period.

The guard transfers its latest sample through an SSH key restricted to the node-specific receiver command. The collector verifies the source, node, period, counters and sample time before publishing snapshots. No keys, addresses, tokens or account identifiers belong in the public files. The publisher runs separately so theme uploads can restore current assets from stored samples. Existing GCP feeds keep their original contract.

Per-node schedules set `quotaSource` to `oci-billed-egress` or `node-traffic-guard`. Atlas reads `/assets/atlas-quota-<UUID>.json`. A missing or expired snapshot shows insufficient data. The latest guard measurements are local interface totals. They can differ from the provider's billing edge, and the guard cannot reconstruct unobserved traffic.

The collectors are outside the native theme ZIP.
