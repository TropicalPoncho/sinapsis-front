// Overlay de /conectar, sobre el canvas, como /atelier.
export default function Marco({ children }: { children: React.ReactNode }) {
  return (
    <div className="atelier fixed inset-0 z-50 overflow-y-auto bg-[#0d0d10] text-white [color-scheme:dark] [font-family:Gotham,sans-serif]">
      <main className="mx-auto flex min-h-full max-w-[420px] flex-col justify-center gap-4 px-6 py-10">
        <h1 className="text-xl">Conectar con Sinápsis</h1>
        {children}
      </main>
    </div>
  )
}
