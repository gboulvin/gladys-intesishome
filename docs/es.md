# IntesisHome

Controle sus aires acondicionados Intesis desde Gladys mediante la nube IntesisHome: encendido, modo, consigna y velocidad del ventilador.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **IntesisHome** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** e introduzca el **usuario** y la **contraseña** de su cuenta IntesisHome (la de la aplicación móvil IntesisHome). Opcionalmente cambie el **intervalo de actualización** (120 s por defecto, mínimo un minuto). Guarde y pulse **Probar la conexión**: la integración indica cuántos aires acondicionados ha encontrado.

La integración funciona solo a través de la nube IntesisHome: se necesita conexión a internet. Gladys guarda las credenciales y nunca se escriben en los registros.

## Uso

Inicie una búsqueda de dispositivos: se ofrece cada aire acondicionado de la cuenta. Cada uno proporciona:

- **Encendido**, **Modo** (auto, frío, calor, seco, ventilador), **Consigna** (10–35 °C) y **Velocidad del ventilador**, todos controlables;
- **Temperatura de la habitación**, de solo lectura.

La velocidad del ventilador es el valor bruto del aparato (0 suele significar automático): las velocidades disponibles dependen del modelo.

## Escenas y paneles

**Disparadores**

- _Aire acondicionado modificado_: un aparato se encendió, apagó o cambió de modo (filtro por aparato, encendido o modo).
- _Aire acondicionado sin conexión_: la nube ya no recibe datos de un aparato.

**Acciones**

- _Ajustar el modo_: apaga un aparato o ajusta su modo (se enciende).
- _Ajustar la consigna_: ajusta la temperatura de consigna.
- _Actualizar los aires acondicionados_: lee la nube de inmediato.

**Widget** — _Aires acondicionados_: temperatura, consigna y estado de hasta tres aparatos, con un botón de actualización.

## Ayuda

¿Una pregunta o un problema? Pregúntelo en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/gboulvin/gladys-intesishome/issues).
