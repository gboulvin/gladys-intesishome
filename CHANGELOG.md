# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Fixed

- An error of Gladys right after the connection (restart, too many requests) no longer stops the integration.

## [1.1.0] - 2026-12-03

### Added

- IntesisHome cloud client: air conditioners of the account are discovered as Gladys devices (power, mode, setpoint, fan speed, room temperature), polled and controllable.
- Scene triggers `ac_state_changed` and `ac_unreachable`, scene actions `set_mode`, `set_temperature` and `refresh_units`, and the `ac_overview` dashboard widget.
- Configuration screen: IntesisHome username and password, refresh interval and a "Test the connection" button.
- Documentation and manifest texts in English, French, German and Spanish; new cover image.

### Changed

- Checked the SDK: `@gladysassistant/integration-sdk` is already at its latest version (0.16.1).

### Removed

- The template demo devices, the Open-Meteo weather example and their manifest entries.

[Unreleased]: https://github.com/gboulvin/gladys-intesishome/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-intesishome/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-intesishome/releases/tag/v1.1.0
