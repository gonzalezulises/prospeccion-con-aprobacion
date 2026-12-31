# Prospección con aprobación humana

La IA redacta mensajes comerciales a partir de datos con fuente, el código marca lo que no cuadra y una persona aprueba cada texto antes de que salga.

**[Abrir la demo](https://gonzalezulises.github.io/prospeccion-con-aprobacion/)** · Las empresas son ficticias y varios borradores traen errores a propósito.

![Prospección con aprobación humana](public/og.png)

## Cómo funciona

1. **Ordena:** cada empresa recibe un puntaje de 0 a 100 con cuatro criterios. Tú decides cuánto pesa cada uno y ves de dónde sale el resultado.
2. **Redacta:** Claude escribe con dos materiales, los datos con fuente de esa empresa y las frases que la firma ya aprobó sobre sí misma.
3. **Contrasta:** el código comprueba que cada dato lleve su cita, que las cifras coincidan y que la fuente tenga menos de 180 días.
4. **Detiene:** no se puede aprobar un mensaje para quien pidió la baja, para quien recibió otro hace menos de 30 días, ni más de tres al día.
5. **Aprueba una persona:** la aprobación vale para el texto exacto que leyó. Si cambia una letra, hay que aprobar de nuevo.

El programa no envía correos. Entrega un archivo con los textos aprobados, quién los aprobó y sus fuentes.

## Usarlo

```bash
npm ci
ant auth login   # o define ANTHROPIC_API_KEY; la CLI ant se instala desde https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
node src/cli.ts ejemplos/campana.json borradores.json
```

Luego abre `borradores.json` con «Abrir otra campaña». Necesita Node 24. A la API de Claude viajan la empresa, el primer nombre, el cargo y los datos con fuente. El correo y el historial del contacto no se envían.

El modelo es Claude Opus 5.6, que exige retención de datos de 30 días. Se cambia en `src/claude.ts`.

## Límites

- El código no entiende el significado: una frase falsa con una cita válida pasa la revisión automática. Por eso aprueba una persona.
- Los datos de cada empresa se cargan a mano; el programa no los busca en internet.
- El límite diario y la espera se cuentan dentro del archivo abierto. Las aprobaciones se pierden al recargar la página.
- El nombre de quien aprueba no está autenticado.

## Desarrollo

```bash
npm run dev      # abre la demo en local
npm run check    # pruebas, tipos y compilación
```

## Licencia

MIT. Las tipografías de `public/fonts` conservan su licencia OFL.
