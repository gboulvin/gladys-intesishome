# IntesisHome

Control your Intesis air conditioners from Gladys through the IntesisHome cloud: power, mode, setpoint and fan speed.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **IntesisHome** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab and enter the **username** and **password** of your IntesisHome account (the one of the IntesisHome mobile app). Optionally change the **refresh interval** (120 s by default, one minute minimum). Save, then use **Test the connection**: the integration tells how many air conditioners it found.

The integration works through the IntesisHome cloud only: an internet connection is required, and the credentials are stored by Gladys, never written to the logs.

## Usage

Run a device scan: every air conditioner of the account is offered. Each one provides:

- **Power**, **Mode** (auto, cool, heat, dry, fan), **Setpoint** (10–35 °C) and **Fan speed**, all controllable;
- **Room temperature**, read-only.

The fan speed is the raw value of the unit (0 usually means automatic): the available speeds depend on your model.

## Scenes and dashboards

**Triggers**

- _Air conditioner changed_: a unit was switched on or off, or changed mode (filter by unit, power or mode).
- _Air conditioner offline_: the cloud no longer receives data from a unit.

**Actions**

- _Set the mode_: switch a unit off, or set its mode (it is switched on).
- _Set the temperature_: set the target temperature.
- _Refresh the air conditioners_: read the cloud now.

**Widget** — _Air conditioners_: room temperature, setpoint and state of up to three units, with a refresh button.

## Help

Have a question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-intesishome/issues).
