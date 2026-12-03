# IntesisHome

Steuern Sie Ihre Intesis-Klimaanlagen über die IntesisHome-Cloud aus Gladys: Ein/Aus, Modus, Solltemperatur und Lüfterstufe.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **IntesisHome** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Reiter **Konfiguration** und geben Sie **Benutzername** und **Passwort** Ihres IntesisHome-Kontos ein (das der IntesisHome-App). Optional ändern Sie das **Aktualisierungsintervall** (standardmäßig 120 s, mindestens eine Minute). Speichern Sie und klicken Sie auf **Verbindung testen**: Die Integration meldet, wie viele Klimaanlagen sie gefunden hat.

Die Integration arbeitet ausschließlich über die IntesisHome-Cloud: Eine Internetverbindung ist erforderlich. Die Zugangsdaten werden von Gladys gespeichert und nie in die Logs geschrieben.

## Verwendung

Starten Sie eine Gerätesuche: Jede Klimaanlage des Kontos wird angeboten. Jede stellt bereit:

- **Betrieb**, **Modus** (Auto, Kühlen, Heizen, Entfeuchten, Lüften), **Solltemperatur** (10–35 °C) und **Lüfterstufe**, alle steuerbar;
- **Raumtemperatur**, nur lesbar.

Die Lüfterstufe ist der Rohwert des Geräts (0 bedeutet meist automatisch): Die verfügbaren Stufen hängen vom Modell ab.

## Szenen und Dashboards

**Auslöser**

- _Klimaanlage geändert_: Eine Klimaanlage wurde ein- oder ausgeschaltet oder wechselte den Modus (Filter nach Gerät, Betrieb oder Modus).
- _Klimaanlage offline_: Die Cloud erhält keine Daten mehr von einer Klimaanlage.

**Aktionen**

- _Modus einstellen_: Schaltet eine Klimaanlage aus oder stellt den Modus ein (sie wird eingeschaltet).
- _Solltemperatur einstellen_: Stellt die Solltemperatur ein.
- _Klimaanlagen aktualisieren_: Liest die Cloud sofort.

**Widget** — _Klimaanlagen_: Raumtemperatur, Solltemperatur und Zustand von bis zu drei Geräten, mit Aktualisieren-Schaltfläche.

## Hilfe

Fragen oder Probleme? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-intesishome/issues).
