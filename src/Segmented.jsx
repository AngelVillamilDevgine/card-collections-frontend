/* EL SELECTOR DE VISTA, EL MISMO EN TODA LA APP (2026-12-10). Angel: «en el inicio hay un
   selector de colecciones y en el mercado un selector de "Todas, Mías, Por aprobar", son en
   esencia lo mismo pero diferentes visualmente; definí una visual unificada para ese
   componente». Eran tres dibujos de la misma pregunta —«¿cuál de estas vistas estoy
   mirando?»—: el riel de álbumes del inicio, las pestañas del Mercado y las píldoras de
   período del Panel, cada uno con su marcado y su hoja.

   La forma es la del selector de álbum, que Angel ya había iterado: UN RIEL con la elegida
   levantada en una pastilla que VIAJA de un lugar a otro. Los estilos (`.segmented`,
   `.segment…`) viven en `styles.css`, porque lo usan el Mercado y el Panel, que viajan aparte.

   · `options`: `{ id, label, shortLabel?, note? }`. `note` es el segundo renglón, chico: el
     dato que hace que el selector informe además de elegir («faltan 12», «3 esperan»).
     `shortLabel` es el rótulo que va en el teléfono cuando son cuatro o más y el nombre
     entero no entra («Dorada» por «Serie Dorada»): los dos están en el DOM y la hoja enciende
     uno, así que no hay nada que medir.
   · `use` es el PREFIJO del nombre de cada botón para el contador de usos (`home.album.` +
     el id). Sin `use` no lleva nombre: es lo que hace el Panel, cuyos botones no se cuentan.
   · Cuántos son y cuál está puesto van en dos variables de estilo: con eso la hoja ubica la
     pastilla sin que nadie mida nada con JavaScript (ver `.segmented::before`). */
export default function Segmented({ label, options, value, onChange, use }) {
  const index = Math.max(0, options.findIndex((option) => option.id === value))
  return (
    <div className={`segmented${options.length > 3 ? ' many' : ''}`} role="group" aria-label={label}
         style={{ '--segments': options.length, '--segment': index }}>
      {options.map((option) => (
        <button data-use={use ? `${use}${option.id}` : undefined}
                key={option.id} type="button" className="segment"
                aria-pressed={option.id === value}
                onClick={() => onChange(option.id)}>
          <span className="segment-label">
            {option.shortLabel ? (
              <>
                <span className="segment-long">{option.label}</span>
                <span className="segment-short">{option.shortLabel}</span>
              </>
            ) : option.label}
          </span>
          {option.note && <span className="segment-note">{option.note}</span>}
        </button>
      ))}
    </div>
  )
}
