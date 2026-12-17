"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"

import { AppShell } from "@/components/layout/app-shell"
import { createClient } from "@/lib/supabase/client"

type Shift = {
  id: string
  name: string
  entry: string
  exit: string | null
  seconds: number
}

type Person = {
  name: string
  seconds: number
  cents: number
}

type TipEvent = {
  id: string
  time: string
  cents: number
  shares: {
    name: string
    cents: number
  }[]
}

type Report = {
  day: string
  shifts: Shift[]
  people: Person[]
  total_cents: number
  assigned_cents: number
  unassigned_cents: number
  events: TipEvent[]
}

const zone = "America/Mexico_City"

function today() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date())

  const get = (k: string) =>
    parts.find(p => p.type === k)?.value

  return `${get("year")}-${get("month")}-${get("day")}`
}

const dateTime = (v: string) =>
  new Intl.DateTimeFormat("es-MX", {
    timeZone: zone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(v))

const money = (cents: number) =>
  new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(Number(cents) / 100)

function duration(seconds: number) {
  const minutes = Math.floor(Number(seconds) / 60)
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

const panel =
  "rounded-2xl border border-[#dde2da] bg-white p-4 sm:p-5 shadow-sm"

const btn =
  "rounded-xl bg-[#174b35] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"

const field =
  "w-full rounded-xl border border-[#dce2d9] bg-white px-3 py-3 text-sm"

export default function PersonalPage() {

  const supabase = useMemo(() => createClient(), [])

  const [tab, setTab] =
    useState<"attendance" | "tips">("attendance")

  const [name, setName] = useState("")
  const [day, setDay] = useState(today)

  const [report, setReport] =
    useState<Report | null>(null)

  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  const latest = useRef(0)
  const lock = useRef(false)

  const load = useCallback(async () => {

    const seq = ++latest.current

    const { data, error } = await supabase.rpc(
      "lm_staff_daily",
      { p_day: day }
    )

    if (seq !== latest.current) return

    if (error) {
      setError(error.message)
      setReport(null)
    } else {
      setReport(data as Report)
      setError("")
    }

    setLoading(false)

  }, [supabase, day])

  useEffect(() => {

    setLoading(true)
    setReport(null)
    void load()

    const id = window.setInterval(
      () => void load(),
      30000
    )

    return () => {
      window.clearInterval(id)
      latest.current++
    }

  }, [load])

  async function clock(action: "entry" | "exit") {

    if (lock.current) return

    if (name.trim().length < 2) {
      setError("Escribe tu nombre completo.")
      return
    }

    lock.current = true

    setBusy(true)
    setError("")
    setMessage("")

    try {

      const { data, error } = await supabase.rpc(
        "lm_staff_clock",
        {
          p_name: name,
          p_action: action,
        }
      )

      if (error) {
        setError(error.message)
        return
      }

      const shift = data as {
        staff_name: string
        entered_at: string
        exited_at: string | null
      }

      setMessage(
        `${shift.staff_name}: ${
          action === "entry" ? "entrada" : "salida"
        } registrada a las ${
          dateTime(
            action === "entry"
              ? shift.entered_at
              : shift.exited_at!
          )
        }.`
      )

      setName("")

      if (day !== today()) {
        setDay(today())
      } else {
        await load()
      }

    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <AppShell
      title="Personal"
      description="Asistencia y propinas del personal."
    >

      <div className="space-y-5">

        <div className="flex gap-2 rounded-2xl bg-[#e8f3eb] p-2">

          {([
            ["attendance", "Asistencia"],
            ["tips", "Propinas"],
          ] as const).map(([key,label]) => (

            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`flex-1 rounded-xl px-4 py-3 text-sm font-semibold ${
                tab === key
                  ? "bg-[#174b35] text-white"
                  : "text-[#174b35]"
              }`}
            >
              {label}
            </button>

          ))}

        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 p-4 text-red-700"
          >
            {error}
          </div>
        )}

        {message && (
          <div
            role="status"
            className="rounded-xl bg-emerald-50 p-4 text-emerald-800"
          >
            {message}
          </div>
        )}

        {tab === "attendance" && (

          <section className={panel}>

            <h2 className="text-lg font-semibold">
              Registrar asistencia
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Escribe tu nombre completo.
              La hora se registra automaticamente.
              Usa el mismo nombre al salir.
            </p>

            <label
              htmlFor="staff-name"
              className="mt-4 block text-sm font-medium"
            >
              Nombre completo
            </label>

            <input
              id="staff-name"
              value={name}
              maxLength={100}
              onChange={e => setName(e.target.value)}
              placeholder="Escribe tu nombre"
              className={`${field} mt-2`}
              autoComplete="off"
            />

            <div className="mt-4 grid grid-cols-2 gap-3">

              <button
                type="button"
                disabled={busy}
                onClick={() => void clock("entry")}
                className={btn}
              >
                Registrar entrada
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void clock("exit")}
                className="rounded-xl border border-[#174b35] px-4 py-3 text-sm font-semibold text-[#174b35] disabled:opacity-50"
              >
                Registrar salida
              </button>

            </div>

          </section>

        )}

        <section className={`${panel} flex flex-wrap items-end gap-3`}>

          <label className="flex-1 text-sm font-medium">

            Fecha de consulta

            <input
              type="date"
              value={day}
              max={today()}
              onChange={e => {
                if (e.target.value) setDay(e.target.value)
              }}
              className={`${field} mt-2`}
            />

          </label>

          <button
            type="button"
            onClick={() => void load()}
            className={btn}
          >
            Actualizar
          </button>

        </section>

        {loading ? (

          <p className="p-5 text-slate-500">
            Cargando registros...
          </p>

        ) : report && report.day === day && (

          <>

            {tab === "attendance" ? (

              <>

                <div className="grid grid-cols-2 gap-3">

                  <div className={panel}>

                    <p className="text-sm text-slate-500">
                      Turnos sin salida registrada
                    </p>

                    <p className="mt-2 text-2xl font-semibold text-[#174b35]">
                      {report.shifts.filter(s => !s.exit).length}
                    </p>

                  </div>

                  <div className={panel}>

                    <p className="text-sm text-slate-500">
                      Registros del dia
                    </p>

                    <p className="mt-2 text-2xl font-semibold">
                      {report.shifts.length}
                    </p>

                  </div>

                </div>

                <section className={panel}>

                  <h2 className="mb-4 text-lg font-semibold">
                    Asistencia del dia
                  </h2>

                  <div className="overflow-x-auto">

                    <table className="w-full min-w-[600px] text-left text-sm">

                      <thead className="bg-[#eef3ed]">
                        <tr>
                          {[
                            "Nombre",
                            "Entrada",
                            "Salida",
                            "Horas del dia",
                          ].map(h => (
                            <th key={h} className="p-3">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>

                      <tbody>

                        {report.shifts.map(s => (

                          <tr key={s.id} className="border-b">

                            <td className="p-3 font-medium">
                              {s.name}
                            </td>

                            <td className="p-3">
                              {dateTime(s.entry)}
                            </td>

                            <td className="p-3">
                              {s.exit
                                ? dateTime(s.exit)
                                : "En turno"}
                            </td>

                            <td className="p-3">
                              {duration(s.seconds)}
                            </td>

                          </tr>

                        ))}

                      </tbody>

                    </table>

                  </div>

                  {!report.shifts.length && (
                    <p className="py-4 text-sm text-slate-500">
                      No hay registros para esta fecha.
                    </p>
                  )}

                </section>

              </>

            ) : (

              <>

                <div className="grid gap-3 sm:grid-cols-3">

                  {([
                    ["Propinas netas del dia", report.total_cents],
                    ["Asignadas al personal", report.assigned_cents],
                    ["Sin asignar", report.unassigned_cents],
                  ] as const).map(([label,value]) => (

                    <div key={label} className={panel}>

                      <p className="text-sm text-slate-500">
                        {label}
                      </p>

                      <p className="mt-2 text-2xl font-semibold text-[#174b35]">
                        {money(value)}
                      </p>

                    </div>

                  ))}

                </div>

                <section className={panel}>

                  <h2 className="mb-2 text-lg font-semibold">
                    Propinas correspondientes al personal
                  </h2>

                  <p className="mb-4 text-sm text-slate-500">
                    Reparto equitativo entre quienes estaban
                    en turno al recibir cada propina.
                    Las ventas devueltas se excluyen.
                  </p>

                  <div className="overflow-x-auto">

                    <table className="w-full text-left text-sm">

                      <thead className="bg-[#eef3ed]">

                        <tr>
                          {[
                            "Nombre",
                            "Horas del dia",
                            "Propinas",
                          ].map(h => (
                            <th key={h} className="p-3">
                              {h}
                            </th>
                          ))}
                        </tr>

                      </thead>

                      <tbody>

                        {report.people.map(p => (

                          <tr key={p.name} className="border-b">

                            <td className="p-3 font-medium">
                              {p.name}
                            </td>

                            <td className="p-3">
                              {duration(p.seconds)}
                            </td>

                            <td className="p-3 font-semibold text-[#174b35]">
                              {money(p.cents)}
                            </td>

                          </tr>

                        ))}

                      </tbody>

                    </table>

                  </div>

                  {!report.people.length && (
                    <p className="py-4 text-sm text-slate-500">
                      No hay personal registrado.
                    </p>
                  )}

                </section>

                <section className={panel}>

                  <h2 className="mb-4 text-lg font-semibold">
                    Detalle de propinas por hora
                  </h2>

                  {report.events.map(e => (

                    <div key={e.id} className="border-b py-3 text-sm">

                      <div className="flex justify-between gap-3">

                        <span>
                          {dateTime(e.time)}
                        </span>

                        <strong>
                          {money(e.cents)}
                        </strong>

                      </div>

                      <p className="mt-1 text-slate-500">

                        {e.shares.length
                          ? e.shares.map(
                              s => `${s.name}: ${money(s.cents)}`
                            ).join(" · ")
                          : "Sin personal registrado en ese horario"}

                      </p>

                    </div>

                  ))}

                  {!report.events.length && (
                    <p className="text-sm text-slate-500">
                      No hay propinas registradas para esta fecha.
                    </p>
                  )}

                </section>

              </>

            )}

          </>

        )}

      </div>

    </AppShell>
  )
}