---
"@maestroq/daemon": patch
"@maestroq/core": patch
---

New `devices[].driver` pins the maestro-runner driver per device (`--driver`). Android jobs under maestro-runner log the runner version and warn when it is older than 1.1.30. Older runners launch right after `pm clear`, and Android's remove-task cleanup kills that launch about a second later, so `launchApp: clearState` flows hang on the splash screen (#49).
