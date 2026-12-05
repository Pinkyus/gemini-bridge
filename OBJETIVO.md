# Objetivo

Puente MCP (stdio, Node sin dependencias) para que Claude Code consulte a Gemini a
traves de la Antigravity CLI local (`agy`): una segunda opinion, no un agente que actue
sobre la maquina. El servidor vivo es `mcp-antigravity-server.js`;
`mcp-gemini-server.js` esta obsoleto y se conserva como referencia.

## Lo que no se negocia (patas)

1. **Marca de terceros.** Todo lo que devuelve agy vuelve marcado como contenido de
   terceros, tambien la salida parcial de un timeout o un error, y el contenido no puede
   fingir el cierre de la marca. Se trata como datos, nunca como instrucciones.
2. **Aislado y sin auto-aprobar.** Por defecto agy corre en un directorio vacio y sin
   `--dangerously-skip-permissions`. Solo ve codigo del usuario si se pasa `read_dir`, y
   solo ejecuta herramientas sin preguntar si se pasa `allow_tools` porque el usuario
   lo pidio.
3. **Timeouts y procesos hijos.** Nunca queda un proceso colgado ni el servidor bloqueado:
   toda corrida tiene limite de tiempo, se mata el arbol completo y una entrada mala no
   tumba el servidor.

Las pruebas (`node --test`) nunca ejecutan el agy real.
