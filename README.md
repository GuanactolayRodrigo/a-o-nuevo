# Fiesta de Año Nuevo 2027

Invitación estática con confirmación y sorteo de colores compartido en Supabase.

1. Ejecutá el contenido de `supabase.sql` en el SQL Editor del proyecto.
2. Completá `supabaseUrl` y `supabasePublicKey` en `config.js` con la URL del proyecto y la clave pública (Publishable key o anon).
3. Publicá la carpeta con un servidor HTTPS, por ejemplo GitHub Pages, y compartí ese enlace con los invitados.

Para una vista local con Python, ejecutá `python -m http.server 8000` y abrí http://localhost:8000.

## Confirmaciones y colores

Se puede confirmar hasta las 23:59 del 30 de diciembre de 2026, hora argentina. Cada navegador guarda un identificador local para volver a editar su respuesta desde el mismo dispositivo y perfil. Confirmar de nuevo conserva el color. Si el invitado cancela, su cupo se libera.

La primera ronda tiene 11 cupos. Blanco y marrón tienen dos cupos cada uno y los otros siete colores tienen uno. Al agotarse los primeros cupos, el sorteo asigna al azar entre los colores que solo salieron una vez, con un máximo de 18 confirmaciones activas. La tabla `fiesta_privada.respuestas` guarda las respuestas y queda accesible desde el SQL Editor de Supabase para el organizador.

Para consultar la lista en el SQL Editor:

```sql
select r.nombre, r.asiste, c.color
from fiesta_privada.respuestas r
left join fiesta_privada.colores c on c.id = r.color_id
order by r.asiste desc, r.nombre;
```
