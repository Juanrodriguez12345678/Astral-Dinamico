import { type ReactNode, useEffect, useRef } from 'react'

export function Dialogo({ titulo, alCerrar, children }: { titulo: string; alCerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    d?.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog ref={ref} aria-label={titulo} onCancel={(e) => { e.preventDefault(); alCerrar() }} onClick={(e) => e.target === ref.current && alCerrar()}>
      <div className="contenido-dialogo">
        <header><h2>{titulo}</h2><button type="button" onClick={alCerrar}>Cerrar</button></header>
        {children}
      </div>
    </dialog>
  )
}
