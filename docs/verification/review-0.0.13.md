# Atlas 0.0.13

Source `e56c6f4f41c76eaf4cc20cf4d3e959ed685d92c3` changes only the manifest version, changelog, downloads and release notes from ca61e5afbdf96aa41d90aebb7ab1c5c59b9f775b. Git confirmed identical runtime, tests, public files, dependencies and companions. This includes PRs 37–40, 42 and 43. PR45 reverted PR44.

The source passed 413 Windows-compatible unit checks covering cycle resets, finance, sorting, display, globe locations, quota data and return routes. The Linux fcntl fixture requires CI. The unchanged runtime previously passed [470 Linux unit/component and companion checks](https://github.com/MagnetOscar/Atlas/actions/runs/52579252363) and [332 browser checks](https://github.com/MagnetOscar/Atlas/actions/runs/52579252328). The release workflow independently repeats the Linux and browser suites before publication. No live route measurements or cloud billing reconciliation are included in these checks.
