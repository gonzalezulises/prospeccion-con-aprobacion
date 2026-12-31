# Decisiones

- **La IA redacta y no califica** (31-dic-2026). El puntaje es una fórmula visible: el mismo dato da siempre el mismo resultado.
- **Dos materiales permitidos** (31-dic-2026). Una frase cita un dato con fuente o es una frase aprobada copiada sin cambios. Lo demás se marca.
- **La pantalla no dice «tiene respaldo»** (31-dic-2026). El código revisa citas, cifras y fechas. La revisión de UX mostró que una frase falsa con cita válida salía como respaldada, así que ahora se pide la lectura de la persona.
- **La aprobación guarda el texto** (31-dic-2026). Se compara con el mensaje actual, y una edición la anula sin lógica adicional.
- **Las reglas viven en `approve`** (31-dic-2026). La baja, la espera y el límite diario se comprueban en `src/engine.ts`, aunque la pantalla oculte el botón.
- **Sin envío** (31-dic-2026). El resultado es un archivo. Conectar un correo es decisión de quien lo use.
