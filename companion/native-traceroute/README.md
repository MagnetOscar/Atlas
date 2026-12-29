# Native Kunming traceroute attachment

This optional Linux attachment runs native `traceroute` in three serial IPv4 ICMP traces to the fixed Kunming Telecom, Unicom and Mobile endpoints already used by the deployment's Komari Ping tasks. It does not use TcpQuality, rootfs, speed tests, IPv6 or arbitrary panel-supplied targets. Results use an explicit ICMP protocol and the existing per-node Agent authentication and leased result endpoints. Hop IPs remain private; the public summary retains only observed ASN paths. No commercial route certification is inferred.

Install code and private configuration under the existing Komari Agent services tree, with state under its data tree. Reuse this node's own Agent token. The service requires raw ICMP privilege and must have CPUQuota=5%, MemoryMax=64M, MemorySwapMax=0, low priority and a 140-second overall systemd limit. It refuses collection without the CPU/memory limits. It stops on sustained competing CPU load or low memory and leaves previous successful data to age normally. It adds no listening port.

Explicit operator consent to Team Cymru is required: public responding hop IPs are queried in a bounded bulk WHOIS request for ASN attribution. No node token or report is sent to that third party. Lookup failures remain unknown, and absent TTL replies are not rewritten as packet-loss measurements.

For the current operator policy use `OnCalendar=*-*-* 19:00:00 UTC`, equivalent to daily 03:00 Asia/Shanghai, with no missed-run catch-up. The host timezone stays unchanged. The nine existing TQ nodes retain their own collector; only their local execution time changes to the same UTC19:00. The server's period is a cooldown, not the execution clock. Preserve real measurement timestamps and allow stored observations to expire.

The native theme ZIP does not include this attachment. Installing or importing this file does not enable a timer. Validation must include the node's identity, exact targets, private file ownership, cgroup limit readback, successful authenticated publication, and existing business-service state; a fixture does not replace a real authorized trial.
