# WizarCon · Cómo habilitar la edición de la Copa

Quien abre el enlace público puede ver las posiciones, filtrar movimientos y compartir o descargar las tarjetas. La organización usa el mismo enlace. Solo necesita entrar a **Acceso de edición** con una cuenta autorizada. No hay que crear cuentas para el público.
La versión de GitHub y los permisos de Firebase se activan por separado. Esperá a completar ambos pasos antes de difundir el enlace. Hacé el cambio cuando no haya una carga de puntos en curso.

## 1. Prepará la cuenta de la persona que lleva los puntos

1. En el teléfono que se usa para cargar puntos, abrí la aplicación con internet. Esperá a que se sincronicen los cambios. Abrí **Copia de seguridad de la Copa** y descargá el archivo JSON. Conservalo en privado.
2. Entrá a [Authentication en el proyecto copa-wizarcon](https://console.firebase.google.com/project/copa-wizarcon/authentication/providers). Si aparece **Comenzar**, presionalo. En **Método de acceso** habilitá **Correo electrónico/contraseña** y guardá. No hace falta activar el enlace sin contraseña.
3. Abrí [Usuarios](https://console.firebase.google.com/project/copa-wizarcon/authentication/users). Elegí **Agregar usuario**, usá un correo al que la persona tenga acceso y una contraseña única generada por un gestor de contraseñas. Si ya tiene una cuenta de correo y contraseña en este proyecto, usá esa cuenta. Copiá su **UID**. Es el identificador que figura en la fila del usuario.

No publiques el correo ni la contraseña en GitHub. Si configurás la cuenta en persona, la persona que va a cargar puntos puede elegir su propia contraseña. No compartas las credenciales de administración de Firebase.

## 2. Protegé la Copa y autorizá solo esa cuenta

1. Abrí [Datos de Realtime Database](https://console.firebase.google.com/project/copa-wizarcon/database/copa-wizarcon-default-rtdb/data). Verificá la instancia **copa-wizarcon-default-rtdb** y el nodo **wizarcon_copa**. Si ya existe **wizarcon_editores**, comprobá que no tenga usuarios desconocidos antes y después de publicar las reglas.
2. Abrí [Reglas](https://console.firebase.google.com/project/copa-wizarcon/database/copa-wizarcon-default-rtdb/rules) y guardá una copia de las reglas actuales. Si esta base es exclusiva de la Copa, copiá todo el contenido de [database.rules.json](./database.rules.json) y pulsá **Publicar**. Desde ese momento, las versiones anteriores ya no pueden escribir. Publicar reglas no borra los puntajes.
3. Volvé a **Datos**. Al lado de la raíz de la base tocá **+** para agregar `wizarcon_editores`. Debe quedar al mismo nivel que `wizarcon_copa`. Dentro de `wizarcon_editores`, agregá como nombre el **UID** que copiaste y como valor el booleano `true` (sin comillas). Si el nodo ya existe, agregá únicamente la entrada del UID. No importes un archivo JSON sobre la raíz.
4. Si la versión 4.5.0 sigue pendiente, abrí la [propuesta de GitHub](https://github.com/NachoMartinez1996/wizarcon/pull/4). Cuando los controles estén en verde, elegí **Merge pull request** y **Confirm merge** para integrarla en `main`. Esperá a que termine [la publicación de Pages](https://github.com/NachoMartinez1996/wizarcon/actions). En la app instalada, buscá actualizaciones, aceptá la nueva versión y verificá el número al pie.

**Si la base tiene otras aplicaciones**, integrá las dos rutas de la Copa con las reglas existentes. Conservá los permisos específicos que correspondan a las demás rutas y quitá cualquier permiso general de lectura o escritura en la raíz. Una concesión general también se aplica a los hijos. Las aplicaciones cliente nunca deben poder escribir en `wizarcon_editores`.

## 3. Comprobá el resultado antes de compartir

- Abrí [WizarCon](https://nachomartinez1996.github.io/wizarcon/) en una ventana privada. Debe figurar **Solo lectura**. Probá el historial y una tarjeta. No deberían aparecer la carga de puntos, los ajustes ni **Deshacer**.
- En el teléfono de la persona autorizada, tocá **Acceso de edición**. Ingresá el correo y la contraseña. **Mantener la sesión en este dispositivo** es opcional y conviene usarlo solo en un teléfono propio. Debe aparecer **Modo edición**. Podés comprobarlo sin modificar los resultados.
- En el simulador de reglas de la consola, comprobá que una escritura sin autenticar en `/wizarcon_copa/puntosEvento/Ravenclaw` sea rechazada. La simulación evita tocar la Copa real.
- Al terminar en un equipo compartido, tocá **Cerrar sesión**. Compartir el enlace o el QR nunca envía la sesión.

## Dar o retirar permisos

Para sumar una persona, creá otra cuenta y agregá su propio UID con valor `true`. Para retirar el permiso, eliminá únicamente su entrada en `wizarcon_editores` o cambiala a `false`. Los demás accesos quedan intactos. La próxima escritura se comprueba en el servidor aun si ese teléfono se quedó sin conexión. Si alguien pierde el dispositivo, quitá primero el permiso y revisá su cuenta en Authentication.

## Cuando se corta la conexión

El público ve la última Copa guardada en su dispositivo. Para empezar a editar hace falta conectarse y verificar el permiso. Si se corta la señal con la edición abierta, los cambios quedan asociados a esa cuenta en ese dispositivo. Cuando vuelve la conexión, WizarCon verifica que los resultados compartidos no hayan cambiado. Si hay diferencias, permite descargar los pendientes para cotejarlos y volver a cargar solo lo que corresponda. Descartar pendientes no borra la Copa publicada.
Las copias pendientes de versiones anteriores a la 4.5.0 no identificaban al editor. Si existe alguna, aparece en **Copia de seguridad de la Copa** al ingresar como editor. Se puede descargar para revisarla y nunca se publica automáticamente.

Los borradores por sesión local de la 4.4.19 también se ofrecen como archivos de rescate, sin adjudicarlos a ningún UID ni enviarlos automáticamente. Si dos pestañas con el mismo UID escriben un borrador local diferente, se conserva la rama de conflicto para su propia cuenta.
