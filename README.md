# antigravity-bridge

Puente entre la **Antigravity CLI** (`agy`) y **Claude Code**, para que Claude pueda
consultar a Gemini.

> La carpeta se sigue llamando `gemini-bridge` por historia. El puente vivo es
> `mcp-antigravity-server.js`.

## Estado

| Pieza | Estado |
|---|---|
| Node v24.21.0 / npm 11.19.0 | OK, en el PATH de usuario |
| Antigravity CLI `agy` 1.5.15 | Instalada por winget |
| Puente MCP `antigravity-bridge` | Escrito, registrado y probado |
| Sesion de Google | Iniciada y verificada |

## Login (ya hecho)

Doble clic en **`login-agy.cmd`**, o en una terminal nueva:

```powershell
agy
```

Imprime una URL de Google, inicias sesion, y las corridas headless del puente
reutilizan esas credenciales. El `.cmd` usa la ruta completa, asi que funciona aunque
la terminal tenga el PATH viejo.

Despues del login hay que **reiniciar Claude Code**: el config de MCP se lee al arrancar.

## Por que ya no es Gemini CLI

Google dejo de servir Gemini CLI y Code Assist a cuentas personales (gratis, AI Pro y
AI Ultra) el **18 de junio de 2026**. El login OAuth devuelve
*"This client is no longer supported for Gemini Code Assist for individuals"*. El
sucesor oficial es la Antigravity CLI, comando `agy`. Solo siguen sirviendo licencias
Code Assist Standard/Enterprise y API keys de pago.

`mcp-gemini-server.js` esta obsoleto y no esta registrado; se conserva como
referencia.

## Herramientas que expone

| Herramienta | Que hace |
|---|---|
| `agy_status` | Ruta y version de la CLI, y si hay sesion iniciada. Diagnostico. |
| `agy_models` | Modelos disponibles para la cuenta. |
| `agy_ask` | Consulta headless (`agy -p`) y devuelve la respuesta. |

Parametros de `agy_ask`: `prompt` (obligatorio), `model`, `read_dir`, `effort`,
`output_format`, `allow_tools`, `timeout_seconds`.

### Seguridad

- Cada llamada a agy corre en un **directorio vacio nuevo**
  (`%TEMP%\antigravity-bridge-*`) que se borra al terminar, y **sin**
  `--dangerously-skip-permissions`. No ve archivos del usuario ni lo que dejo otra corrida.
- Para que lea codigo hay que pasarle `read_dir` a proposito, que se traduce a `--add-dir`.
  Se convierte a ruta absoluta y, si no es un directorio existente, la consulta falla con
  un error claro en vez de seguir sin el codigo.
- `model` y `effort` se validan antes de llegar a agy (nada que empiece con `-`).
- `allow_tools: true` es lo unico que deja a agy ejecutar herramientas sin preguntar.
  Solo si el usuario lo pide.
- La salida de agy (respuesta, salida parcial por timeout o error) vuelve entre marcas
  `<<<TERCEROS etiqueta>>>` ... `<<<FIN TERCEROS etiqueta>>>` con una etiqueta aleatoria
  por llamada, asi el contenido no puede fingir el cierre. Claude la trata como datos.
- Doble timeout: el `--print-timeout` de la propia CLI mas un kill 30 s despues. En
  Windows se mata el arbol completo (`taskkill /T /F`), no solo agy.exe.
- Si el cliente cierra la conexion (stdin), se matan las corridas en curso y el servidor
  sale; no espera hasta 15 minutos.
- Si no hay sesion, las tres herramientas fallan con un mensaje claro en vez de esperar
  a que alguien pegue un codigo de autenticacion.

No se uso `--mode plan` para el aislamiento: en modo headless devuelve un plan en lugar
de una respuesta. El aislamiento se consigue con el directorio vacio y sin permisos.

## Como quedo registrado

En `C:\Users\josse\.claude.json`, ambito de usuario:

```json
"antigravity-bridge": {
  "type": "stdio",
  "command": "C:/Users/josse/AppData/Local/Programs/nodejs/node.exe",
  "args": ["C:/Users/josse/OneDrive/Documentos/Starog/gemini-bridge/mcp-antigravity-server.js"]
}
```

Las rutas van con **barra normal** a proposito: con backslashes se rompieron al escribir
el JSON y el servidor no arrancaba.

## Probado el 2026-11-23, funcionando

Con sesion iniciada, de punta a punta por el servidor MCP:

- `agy_status` -> `authenticated: true`
- `agy_ask` -> respuesta real de Gemini a una pregunta tecnica
- `agy_models` -> lista de modelos
- Aislamiento verificado: se le pidio listar los archivos de su directorio de trabajo
  y respondio "DIRECTORIO VACIO". No ve archivos del usuario salvo que se le pase `read_dir`.

Modelos que ofrece la cuenta:

```
gemini-3.8-flash-high      Gemini 3.8 Flash (High)
gemini-3.8-flash-medium    Gemini 3.8 Flash (Medium)
gemini-3.8-flash-low       Gemini 3.8 Flash (Low)
claude-sonnet-4-6          Claude Sonnet 4.6 (Thinking)
claude-opus-4-6-thinking   Claude Opus 4.6 (Thinking)
gpt-oss-120b-medium        GPT-OSS 120B (Medium)
```

Se pasan con el parametro `model` de `agy_ask`.

## Pruebas

```
node --test
```

Desde la raiz del repo, sin dependencias. Usan un agy falso (`test/fake-agy.js`) via
`AGY_BRIDGE_BIN`: nunca ejecutan la CLI real ni gastan cuota. Si `AGY_BRIDGE_BIN` esta
definida pero no existe, el puente no cae al agy real. `AGY_BRIDGE_KILL_MARGIN_S` achica
el margen del timeout para que la prueba de cuelgue tarde ~10 s.

## Otras notas del entorno

- Node estaba instalado pero fuera del PATH; por eso `npm` y `gemini` "no existian".
  Arreglado agregando `C:\Users\josse\AppData\Local\Programs\nodejs` y
  `C:\Users\josse\AppData\Roaming\npm` al PATH de usuario.
- La politica de ejecucion de PowerShell esta en `Restricted`, asi que los shims `.ps1`
  no corren. Por eso `login-agy.cmd` es `.cmd` y no `.ps1`.
- La app de escritorio de Gemini (1.21.1) no esta afectada por el cierre: es el producto
  de consumo, otra cosa.
