"use client"

import { useSearchParams } from "next/navigation"
import { Suspense } from "react"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  Printer,
  Search,
  ShoppingBasket,
  Smartphone,
  Trash2,
  X,
  Zap,
} from "lucide-react"

import { AppShell } from "@/components/layout/app-shell"
import {
  TicketBranding,
  TicketFooter,
} from "@/components/tickets/ticket-branding"
import { Input } from "@/components/ui/input"
import { useBusinessSettings } from "@/hooks/use-business-settings"
import { createClient } from "@/lib/supabase/client"

type Product = {
  retail_department: string
  id: string
  sku: string | null
  name: string
  unit: string
  sale_price: number
  current_stock: number
  category: {
    name: string
  } | null
}

type CartItem = {
  product_id: string
  name: string
  unit: string
  quantity: number
  unit_price: number
  available_stock: number
}

type MixedOrder = {
  id: string
  order_number: number
  order_type: "table" | "takeaway"
  table_number: string | null
  status: string
  sale_id: string | null
  total: number
  items: {
    id: string
    product_name: string
    variant_name: string | null
    quantity: number
    unit_price: number
    line_total: number
  }[]
}

type SaleResult = {
  success: boolean
  sale_id: string
  folio: string
  ticket_number: string
  subtotal: number
  discount: number
  total: number
  payment_method: string
  sold_at: string
}

function money(value: number) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(Number(value || 0))
}

function formatQuantity(value: number) {
  return Number(value || 0).toLocaleString("es-MX", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  })
}


type WeightMode = "kg" | "g"

type ProductSaleCardProps = {
  product: Product
  inCartQuantity: number
  onAdd: (product: Product, quantityKg: number) => void
}

function ProductSaleCard({
  product,
  inCartQuantity,
  onAdd,
}: ProductSaleCardProps) {
  const isWeight = ["kg", "kilo", "kilogramo"].includes(
    product.unit.trim().toLowerCase()
  )

  const isFractional =
    isWeight || ["litro", "l", "lt"].includes(
      product.unit.trim().toLowerCase()
    )

  const [mode, setMode] = useState<WeightMode>("kg")
  const [amount, setAmount] = useState("1")

  const stock = Number(product.current_stock || 0)
  const price = Number(product.sale_price || 0)
  const numericAmount = Math.max(Number(amount || 0), 0)

  const quantityKg =
    isWeight && mode === "g"
      ? numericAmount / 1000
      : numericAmount

  const increment = mode === "g" ? 50 : 1
  const minimum = !isFractional
    ? 1
    : mode === "g" && isWeight ? 50 : 0.001

  const unavailable =
    stock <= 0 ||
    price <= 0

  const exceedsStock =
    quantityKg > stock

  function changeMode(nextMode: WeightMode) {
    setMode(nextMode)
    setAmount(nextMode === "g" ? "50" : "1")
  }

  function changeAmount(nextAmount: number) {
    setAmount(
      String(
        Math.max(
          nextAmount,
          minimum,
        ),
      ),
    )
  }

  function addToCart() {
    if (
      unavailable ||
      quantityKg <= 0 ||
      (!isFractional && !Number.isInteger(quantityKg)) ||
      exceedsStock
    ) {
      return
    }

    onAdd(
      product,
      Number(quantityKg.toFixed(3)),
    )

    setAmount(mode === "g" ? "50" : "1")
  }

  return (
    <article className="relative min-w-0 max-w-full overflow-hidden rounded-xl border border-[#e0e5dd] bg-white p-3 transition hover:border-[#9db4a3] hover:shadow-sm">
      {inCartQuantity > 0 && (
        <span className="absolute right-3 top-3 flex h-7 min-w-7 items-center justify-center rounded-full bg-[#1f6a3a] px-2 text-xs font-semibold text-white">
          {formatQuantity(inCartQuantity)}
        </span>
      )}

      <div className="pr-10">
        <p className="font-semibold leading-5 text-[#172018]">
          {product.name}
        </p>

        <p className="mt-1 text-xs text-slate-400">
          {product.sku ?? "Sin SKU"} ?{" "}
          {product.category?.name ??
            "Sin categor?a"}
        </p>
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <p className="text-base font-semibold text-[#1f6a3a]">
            {money(price)}
          </p>

          <p className="mt-0.5 text-xs text-slate-400">
            por {product.unit}
          </p>
        </div>

        <p
          className={
            stock > 0
              ? "text-xs text-slate-500"
              : "text-xs font-medium text-red-600"
          }
        >
          {stock > 0
            ? `${formatQuantity(stock)} ${product.unit}`
            : "Agotado"}
        </p>
      </div>

      {isWeight && (
      <div className="mt-4 grid min-w-0 w-full grid-cols-2 gap-1 rounded-xl bg-[#f5f7f3] p-1">
        <button
          type="button"
          onClick={() => changeMode("kg")}
          className={`min-w-0 h-9 rounded-lg px-2 text-sm font-semibold transition ${
            mode === "kg"
              ? "bg-[#102019] text-white shadow-sm"
              : "text-slate-500 hover:bg-white"
          }`}
        >
          Kilogramos
        </button>

        <button
          type="button"
          onClick={() => changeMode("g")}
          className={`min-w-0 h-9 rounded-lg px-2 text-sm font-semibold transition ${
            mode === "g"
              ? "bg-[#102019] text-white shadow-sm"
              : "text-slate-500 hover:bg-white"
          }`}
        >
          Gramos
        </button>
      </div>

      )}

      <div className="mt-3 flex min-w-0 w-full items-center gap-2">
        <button
          type="button"
          onClick={() =>
            changeAmount(
              numericAmount - increment,
            )
          }
          disabled={unavailable}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#dfe4dc] bg-white hover:bg-[#f5f7f3] disabled:opacity-40"
        >
          <Minus className="h-4 w-4" />
        </button>

        <div className="relative min-w-0 flex-1">
          <input
            type="number"
            min={minimum}
            step={!isFractional ? 1 : mode === "g" ? 50 : 0.001}
            value={amount}
            disabled={unavailable}
            onChange={(event) =>
              setAmount(event.target.value)
            }
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                addToCart()
              }
            }}
            className="h-10 w-full rounded-xl border border-[#dfe4dc] bg-white px-3 pr-12 text-center text-sm font-semibold outline-none focus:border-[#1f6a3a] focus:ring-4 focus:ring-[#1f6a3a]/10 disabled:bg-slate-50"
          />

          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">
            {isWeight ? mode : product.unit}
          </span>
        </div>

        <button
          type="button"
          onClick={() =>
            changeAmount(
              numericAmount + increment,
            )
          }
          disabled={unavailable}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#dfe4dc] bg-white hover:bg-[#f5f7f3] disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {isWeight && mode === "g" &&
        numericAmount > 0 && (
          <p className="mt-2 text-center text-xs text-slate-400">
            {formatQuantity(numericAmount)} g ={" "}
            {formatQuantity(quantityKg)} kg
          </p>
        )}

      {exceedsStock && (
        <p className="mt-2 text-xs font-medium text-red-600">
          La cantidad supera la existencia disponible.
        </p>
      )}

      <button
        type="button"
        onClick={addToCart}
        disabled={
          unavailable ||
          quantityKg <= 0 ||
          exceedsStock
        }
        className="mt-3 flex h-10 w-full items-center justify-center rounded-xl bg-[#102019] text-sm font-semibold text-white hover:bg-[#174f2d] disabled:cursor-not-allowed disabled:bg-slate-300"
      >
        {stock <= 0
          ? "Producto agotado"
          : price <= 0
            ? "Sin precio de venta"
            : "Agregar al carrito"}
      </button>
    </article>
  )
}

export default function PuntoDeVentaPage() {
  return (
    <Suspense fallback={<div className="p-6">Cargando...</div>}>
      <SharedPointOfSale />
    </Suspense>
  )
}

function SharedPointOfSale() {

  const searchParams = useSearchParams()

  const abarrotes =
    searchParams.get("department") === "abarrotes"

  function switchDepartment() {
    if (submitting) return

    setSearch("")
    setCategory("")

    const url = new URL(window.location.href)

    if (abarrotes) {
      url.searchParams.delete("department")
    } else {
      url.searchParams.set("department", "abarrotes")
    }

    window.history.pushState(
      null,
      "",
      url.pathname + url.search
    )
  }
  const supabase = useMemo(() => createClient(), [])
  const { settings } = useBusinessSettings()

  const searchRef = useRef<HTMLInputElement | null>(null)

  const [products, setProducts] = useState<Product[]>([])
  const [cart, setCart] = useState<CartItem[]>([])
  const [mixedOrders, setMixedOrders] = useState<MixedOrder[]>([])
  const [selectedOrders, setSelectedOrders] = useState<MixedOrder[]>([])
  const [showMixedOrders, setShowMixedOrders] = useState(false)

  async function loadMixedOrders() {
    const { data, error } = await supabase.rpc(
      "get_restaurant_active_orders"
    )

    if (error) {
      setError(error.message)
      return
    }

    const available = ((data ?? []) as MixedOrder[]).filter(
      (order) =>
        !order.sale_id &&
        ["pending", "preparing", "ready", "delivered"].includes(order.status)
    )

    setMixedOrders(available)
    setShowMixedOrders(true)
  }

  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("")
  const [paymentMethod, setPaymentMethod] = useState<
    "cash" | "card" | "transfer"
  >("cash")
  const [discount, setDiscount] = useState("0")
  const [cashReceived, setCashReceived] = useState("")
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [lastSale, setLastSale] = useState<SaleResult | null>(null)
  const [lastSaleItems, setLastSaleItems] = useState<CartItem[]>([])

  const loadProducts = useCallback(async () => {
    setLoading(true)
    setError("")

    const { data, error: productsError } = await supabase
      .from("products")
      .select(`
        id,
        sku,
        name,
        unit,
        sale_price,
        current_stock,
        retail_department,
        category:categories (
          name
        )
      `)
      .eq("active", true)
      .order("name")

    if (productsError) {
      setError(productsError.message)
      setLoading(false)
      return
    }

    setProducts((data ?? []) as unknown as Product[])
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProducts()
    }, 0)

    return () => window.clearTimeout(timer)
  }, [loadProducts])

  useEffect(() => {
    searchRef.current?.focus()
  }, [])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "F2") {
        event.preventDefault()
        searchRef.current?.focus()
      }

      if (event.key === "F8") {
        event.preventDefault()
        void completeSale()
      }

      if (event.key === "Escape") {
        setLastSale(null)
      }
    }

    window.addEventListener("keydown", handleKeyDown)

    return () => {
      window.removeEventListener("keydown", handleKeyDown)
    }
  })

  useEffect(() => {
    const params = new URLSearchParams(
      window.location.search
    )

    const requested = params.get("mixed_orders")

    if (!requested) return

    const ids = requested.split(",").filter(Boolean)
    let cancelled = false

    async function importOrders() {
      const { data, error } = await supabase.rpc(
        "get_restaurant_active_orders"
      )

      if (cancelled) return

      if (error) {
        setError(error.message)
        return
      }

      const available = ((data ?? []) as MixedOrder[])
        .filter(
          (order) =>
            !order.sale_id &&
            ["pending", "preparing", "ready", "delivered"].includes(order.status)
        )

      const selected = available.filter(
        (order) => ids.includes(order.id)
      )

      if (selected.length !== new Set(ids).size) {
        setError(
          "Uno de los pedidos ya fue cobrado, no existe o no esta listo."
        )
        return
      }

      setMixedOrders(available)
      setSelectedOrders((current) => [
        ...current.filter(
          (order) => !selected.some(
            (item) => item.id === order.id
          )
        ),
        ...selected,
      ])
      setShowMixedOrders(false)

      setMessage(
        "Cuenta del restaurante agregada. Selecciona los productos de verduleria."
      )

      const url = new URL(window.location.href)
      url.searchParams.delete("mixed_orders")
      window.history.replaceState({}, "", url.toString())
    }

    void importOrders()

    return () => {
      cancelled = true
    }
  }, [supabase])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)

    if (params.get("restore_mixed") !== "1") return

    try {
      const saved = sessionStorage.getItem(
        "lm_mixed_cart"
      )

      if (!saved) return

      const draft = JSON.parse(saved)

      setCart(draft.cart ?? [])
      setDiscount(draft.discount ?? "0")
      setCashReceived(draft.cashReceived ?? "")
      setPaymentMethod(draft.paymentMethod ?? "cash")
      setSelectedOrders(draft.selectedOrders ?? [])

      sessionStorage.removeItem("lm_mixed_cart")

      const url = new URL(window.location.href)
      url.searchParams.delete("restore_mixed")

      if (draft.department === "abarrotes") {
        url.searchParams.set("department", "abarrotes")
      }
      window.history.replaceState({}, "", url.toString())

    } catch {
      setError("No se pudo recuperar el carrito.")
    }
  }, [])

  function openRestaurantMenu() {
    if (submitting) return

    try {
      sessionStorage.setItem(
        "lm_mixed_cart",
        JSON.stringify({
          cart,
          department: abarrotes ? "abarrotes" : "verduleria",
          discount,
          cashReceived,
          paymentMethod,
          selectedOrders,
        })
      )

      window.location.href = "/ordenar?from_pos=1"

    } catch {
      setError("No se pudo guardar el carrito.")
    }
  }

  useEffect(() => {
    if (selectedOrders.length === 0 || submitting) return

    let cancelled = false

    async function refreshMixedOrders() {
      const { data, error } = await supabase.rpc(
        "get_restaurant_active_orders"
      )

      if (cancelled || error || !Array.isArray(data)) return

      const active = data as MixedOrder[]

      setSelectedOrders((current) =>
        current.map((order) =>
          active.find((item) => item.id === order.id)
          ?? { ...order, status: "unavailable" }
        )
      )

      setMixedOrders(active)
    }

    const interval = window.setInterval(
      () => void refreshMixedOrders(),
      5000
    )

    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [supabase, selectedOrders.length, submitting])

  const departmentProducts = useMemo(
    () => products.filter((product) =>
      abarrotes
        ? product.retail_department === "abarrotes"
        : product.retail_department !== "abarrotes"
    ),
    [products, abarrotes]
  )

  const categories = useMemo(() => {
    const values = new Set(
      departmentProducts
        .map((product) => product.category?.name)
        .filter((value): value is string => Boolean(value)),
    )

    return Array.from(values).sort()
  }, [departmentProducts])

  useEffect(() => {
    if (categories.length > 0 && !categories.includes(category)) {
      setCategory(
        categories.find((name) =>
          name.toLowerCase() === "verduras"
        ) ?? categories[0]
      )
    }
  }, [categories, category])

  const filteredProducts = useMemo(() => {
    const value = search.trim().toLowerCase()

    return departmentProducts.filter((product) => {
      const matchesSearch =
        !value ||
        product.name.toLowerCase().includes(value) ||
        product.sku?.toLowerCase().includes(value)

      const matchesCategory =
        
        product.category?.name === category

      return matchesSearch && matchesCategory
    })
  }, [departmentProducts, search, category])

  const subtotal = useMemo(
    () =>
      cart.reduce(
        (total, item) =>
          total + item.quantity * item.unit_price,
        0,
      ),
    [cart],
  )

  const restaurantSubtotal = selectedOrders.reduce(
    (sum, order) => sum + Number(order.total),
    0
  )

  const combinedSubtotal = Number(
    (subtotal + restaurantSubtotal).toFixed(2)
  )

  const mixedRequestRef = useRef<{
    signature: string
    id: string
  } | null>(null)

  const mixedBusyRef = useRef(false)

  const discountAmount = Math.max(
    Number(discount || 0),
    0,
  )

  const total = Math.max(Number((combinedSubtotal - discountAmount).toFixed(2)), 0)
  const received = Math.max(
    Number(cashReceived || 0),
    0,
  )

  const change =
    paymentMethod === "cash"
      ? Math.max(received - total, 0)
      : 0

  function addProduct(
    product: Product,
    quantityKg: number,
  ) {
    setError("")
    setMessage("")
    setLastSale(null)

    const stock =
      Number(product.current_stock || 0)

    const price =
      Number(product.sale_price || 0)

    if (stock <= 0) {
      setError(
        `${product.name} est? agotado.`,
      )
      return
    }

    if (price <= 0) {
      setError(
        `${product.name} no tiene precio de venta.`,
      )
      return
    }

    if (
      !Number.isFinite(quantityKg) ||
      quantityKg <= 0
    ) {
      setError(
        "La cantidad debe ser mayor a cero.",
      )
      return
    }

    let quantityExceeded = false

    setCart((current) => {
      const existing = current.find(
        (item) =>
          item.product_id === product.id,
      )

      const currentQuantity =
        existing?.quantity ?? 0

      const nextQuantity =
        Number(
          (
            currentQuantity +
            quantityKg
          ).toFixed(3),
        )

      if (nextQuantity > stock) {
        quantityExceeded = true
        return current
      }

      if (existing) {
        return current.map((item) =>
          item.product_id === product.id
            ? {
                ...item,
                quantity: nextQuantity,
              }
            : item,
        )
      }

      return [
        ...current,
        {
          product_id: product.id,
          name: product.name,
          unit: product.unit,
          quantity: Number(
            quantityKg.toFixed(3),
          ),
          unit_price: price,
          available_stock: stock,
        },
      ]
    })

    window.setTimeout(() => {
      if (quantityExceeded) {
        setError(
          `No puedes agregar m?s de ${formatQuantity(
            stock,
          )} ${product.unit} de ${product.name}.`,
        )
        return
      }

      setMessage(
        `${formatQuantity(
          quantityKg,
        )} ${product.unit} de ${product.name} agregado a la venta.`,
      )
    }, 0)
  }

  function updateQuantity(
    productId: string,
    value: number,
  ) {
    setCart((current) =>
      current.map((item) => {
        if (item.product_id !== productId) return item

        const fractional = [
          "kg", "kilo", "kilogramo", "litro", "l", "lt"
        ].includes(item.unit.trim().toLowerCase())

        if (!Number.isFinite(value)) return item

        if (!fractional && item.available_stock < 1) {
          return item
        }

        const safeValue = fractional
          ? Math.max(
              0.001,
              Math.min(value, item.available_stock)
            )
          : Math.max(
              1,
              Math.min(
                Math.round(value),
                Math.floor(item.available_stock)
              )
            )

        return {
          ...item,
          quantity: Number(safeValue.toFixed(3)),
        }
      }),
    )
  }

  function removeProduct(productId: string) {
    setCart((current) =>
      current.filter(
        (item) => item.product_id !== productId,
      ),
    )
  }

  function clearSale() {
    if (submitting || (cart.length === 0 && selectedOrders.length === 0)) return

    const confirmed = window.confirm(
      "Ã‚Â¿Deseas limpiar la venta actual?",
    )

    if (!confirmed) return

    setCart([])
    setSelectedOrders([])
    setMixedOrders([])
    setShowMixedOrders(false)
    mixedRequestRef.current = null
    setDiscount("0")
    setCashReceived("")
    setPaymentMethod("cash")
  }

  async function completeSale() {
    setError("")
    setMessage("")

    if (submitting || mixedBusyRef.current) return

    if (cart.length === 0 && selectedOrders.length > 0) {
      setError("Agrega productos de verduleria o abarrotes para la venta mixta. Para cobrar solo restaurante, utiliza Pedidos.")
      return
    }

    if (cart.length === 0) {
      setError("Agrega al menos un producto.")
      return
    }

    if (
      selectedOrders.some(
        (order) =>
          order.sale_id ||
          !["pending", "preparing", "ready", "delivered"].includes(order.status)
      )
    ) {
      setError(
        "Hay pedidos que ya fueron cobrados o no estan disponibles."
      )
      return
    }

    if (discountAmount > combinedSubtotal) {
      setError(
        "El descuento no puede superar el subtotal.",
      )
      return
    }

    if (
      paymentMethod === "cash" &&
      received < total
    ) {
      setError(
        "El efectivo recibido es menor al total.",
      )
      return
    }

    setSubmitting(true)

    const groceryItems = cart.map((item) => ({
      product_id: item.product_id,
      quantity: item.quantity,
      unit_price: item.unit_price,
    }))

    const orderIds = selectedOrders.map(
      (order) => order.id
    ).sort()

    const isMixed = orderIds.length > 0

    const signature = JSON.stringify({
      groceryItems,
      orderIds,
      paymentMethod,
      discountAmount,
      total,
    })

    if (isMixed) {
      if (mixedRequestRef.current?.signature !== signature) {
        mixedRequestRef.current = {
          signature,
          id: crypto.randomUUID(),
        }
      }
    }

    mixedBusyRef.current = true

    let response

    try {
      response = isMixed
        ? await supabase.rpc("register_mixed_order_sale", {
            p_grocery_items: groceryItems,
            p_order_ids: orderIds,
            p_payment_method: paymentMethod,
            p_request_id: mixedRequestRef.current!.id,
            p_expected_total: total,
            p_discount: discountAmount,
          })
        : await supabase.rpc("register_sale", {
            p_items: groceryItems,
            p_payment_method: paymentMethod,
            p_discount: discountAmount,
            p_notes: null,
          })
    } catch {
      setError("No se pudo confirmar la venta. Verifica la conexion antes de reintentar.")
      setSubmitting(false)
      return
    } finally {
      mixedBusyRef.current = false
    }

    const { data, error: saleError } = response

    if (saleError) {
      setError(saleError.message)
      setSubmitting(false)
      return
    }

    const result = data as SaleResult

    setLastSale(result)
    setLastSaleItems([
      ...cart,
      ...selectedOrders.flatMap((order) =>
        order.items.map((item) => ({
          product_id: `restaurant:${item.id}`,
          name: item.variant_name
            ? `${item.product_name} - ${item.variant_name}`
            : item.product_name,
          unit: "pza",
          quantity: Number(item.quantity),
          unit_price: Number(item.unit_price),
          available_stock: 0,
        }))
      ),
    ])
    setMessage(
      `Venta ${result.folio} registrada correctamente.`,
    )

    setCart([])
    setSelectedOrders([])
    setMixedOrders([])
    setShowMixedOrders(false)
    mixedRequestRef.current = null
    setDiscount("0")
    setCashReceived("")
    setPaymentMethod("cash")
    setSubmitting(false)

    await loadProducts()

    if (settings.auto_print_ticket) {
      window.setTimeout(() => {
        window.print()
      }, 350)
    }
  }

  return (
    <AppShell
      title={abarrotes ? "Abarrotes" : "Punto de venta"}
      description="Venta rÃƒÂ¡pida al pÃƒÂºblico general."
    >
      {error && (
        <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 print:hidden">
          {error}
        </div>
      )}

      {message && (
        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 print:hidden">
          <CheckCircle2 className="h-5 w-5" />
          {message}
        </div>
      )}

      <div className="grid min-w-0 min-h-[calc(100vh-150px)] gap-5 xl:grid-cols-[minmax(0,1fr)_430px] print:hidden">
        <section className="flex min-h-0 min-w-0 w-full flex-col overflow-hidden rounded-2xl border border-[#dde2da] bg-white shadow-sm">
          <div className="border-b border-[#e6eae4] p-4 sm:p-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

              <input
                ref={searchRef}
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                placeholder="Buscar producto o SKU..."
                className="h-12 w-full rounded-2xl border border-[#d9dfd6] bg-[#f8f9f6] pl-12 pr-20 text-sm outline-none transition focus:border-[#1f6a3a] focus:bg-white focus:ring-4 focus:ring-[#1f6a3a]/10"
              />

              <span className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg border border-[#dce1d9] bg-white px-2 py-1 text-[10px] font-semibold text-slate-400">
                F2
              </span>
            </div>

            <div className="mt-4 flex min-w-0 max-w-full gap-2 overflow-x-auto pb-1">
              {categories.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCategory(item)}
                  className={`shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-medium transition ${
                    category === item
                      ? "bg-[#102019] text-white"
                      : "border border-[#dfe4dc] bg-white text-slate-600 hover:bg-[#f5f7f3]"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-4 sm:p-5">
            {loading ? (
              <div className="flex min-h-96 items-center justify-center">
                <Loader2 className="h-7 w-7 animate-spin text-[#1f6a3a]" />
              </div>
            ) : (
              <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {filteredProducts.map(
                  (product) => {
                    const inCart =
                      cart.find(
                        (item) =>
                          item.product_id ===
                          product.id,
                      )

                    return (
                      <ProductSaleCard
                        key={product.id}
                        product={product}
                        inCartQuantity={
                          inCart?.quantity ?? 0
                        }
                        onAdd={addProduct}
                      />
                    )
                  },
                )}

                {filteredProducts.length === 0 && (
                  <div className="col-span-full flex min-h-80 flex-col items-center justify-center text-center">
                    <ShoppingBasket className="h-8 w-8 text-slate-300" />
                    <p className="mt-4 text-sm font-medium text-slate-600">
                      No se encontraron productos.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        <section className="flex min-h-0 flex-col rounded-2xl border border-[#dde2da] bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-[#e6eae4] px-5 py-4">
            <div>
              <p className="text-sm font-semibold">
                Venta actual
              </p>

              <p className="mt-0.5 text-xs text-slate-400">
                {cart.length} productos + {selectedOrders.length} pedidos
              </p>
            </div>

            <button
              type="button"
              onClick={clearSale}
              disabled={submitting || (cart.length === 0 && selectedOrders.length === 0)}
              className="rounded-xl px-3 py-2 text-xs font-medium text-slate-400 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
            >
              Limpiar
            </button>
          </div>

          <div className="border-b border-[#e6eae4] p-4">
            <button
              type="button"
              disabled={submitting}
              onClick={openRestaurantMenu}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#1f6a3a] font-semibold text-[#1f6a3a]"
            >
              <Plus className="h-4 w-4" />
              Agregar platillos del restaurante
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={switchDepartment}
              className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#1f6a3a] font-semibold text-[#1f6a3a] disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
              {abarrotes
                ? "Agregar productos de verduleria"
                : "Agregar productos de abarrotes"}
            </button>
{showMixedOrders && (
              <div className="mt-3 max-h-60 space-y-2 overflow-y-auto rounded-xl border border-[#dfe4dc] p-3">
                <div className="flex justify-between">
                  <p className="text-sm font-semibold">
                    Pedidos del restaurante
                  </p>

                  <button
                    type="button"
                    onClick={() => setShowMixedOrders(false)}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {mixedOrders.length === 0 && (
                  <p className="text-sm text-slate-500">
                    No hay pedidos disponibles.
                  </p>
                )}

                {mixedOrders.map((order) => {
                  const selected = selectedOrders.some(
                    (item) => item.id === order.id
                  )

                  return (
                    <button
                      key={order.id}
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        setSelectedOrders((current) =>
                          selected
                            ? current.filter(
                                (item) => item.id !== order.id
                              )
                            : [...current, order]
                        )
                      }
                      className={`w-full rounded-xl border p-3 text-left text-sm ${
                        selected
                          ? "border-[#1f6a3a] bg-[#e8f3eb]"
                          : "border-[#dfe4dc] bg-white"
                      }`}
                    >
                      <div className="flex justify-between font-semibold">
                        <span>
                          Pedido #{order.order_number}
                        </span>
                        <span>{money(order.total)}</span>
                      </div>

                      <p className="text-xs text-slate-500">
                        {order.order_type === "table"
                          ? `Mesa ${order.table_number}`
                          : "Para llevar"}
                      </p>

                      {order.items.map((item) => (
                        <p key={item.id} className="mt-1 text-xs">
                          {item.quantity} x {item.product_name}
                        </p>
                      ))}

                      <p className="mt-2 text-xs font-semibold text-[#1f6a3a]">
                        {selected ? "Seleccionado" : "Agregar"}
                      </p>
                    </button>
                  )
                })}
              </div>
            )}

            {selectedOrders.map((order) => (
              <div
                key={order.id}
                className="mt-2 rounded-xl bg-[#eef3ed] p-3 text-sm"
              >
                <div className="flex justify-between">
                  <strong>Pedido #{order.order_number}</strong>
<span className="text-xs font-semibold text-[#1f6a3a]">
  {order.status === "pending"
    ? "Pendiente"
    : order.status === "preparing"
      ? "Preparando"
      : order.status === "ready"
        ? "Listo"
        : order.status === "delivered"
          ? "Entregado"
          : "No disponible"}
</span>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      setSelectedOrders((current) =>
                        current.filter(
                          (item) => item.id !== order.id
                        )
                      )
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {order.items.map((item) => (
                  <p key={item.id}>
                    {item.quantity} x {item.product_name}
                  </p>
                ))}

                <p className="mt-2 font-semibold">
                  {money(order.total)}
                </p>
              </div>
            ))}
          </div>

          <div className="min-h-48 flex-1 divide-y divide-[#edf0eb] overflow-y-auto">
            {cart.map((item) => (
              <article
                key={item.product_id}
                className="p-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {item.name}
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      Disponible:{" "}
                      {formatQuantity(
                        item.available_stock,
                      )}{" "}
                      {item.unit}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      removeProduct(item.product_id)
                    }
                    className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-[1fr_auto] items-end gap-3">
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-400">
                      Cantidad
                    </p>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(
                            item.product_id,
                            item.quantity - (["kg", "litro", "l", "lt"].includes(item.unit.toLowerCase()) ? 0.1 : 1),
                          )
                        }
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#dfe4dc]"
                      >
                        <Minus className="h-4 w-4" />
                      </button>

                      <input
                        type="number"
                        min="0.001"
                        max={item.available_stock}
                        step="0.001"
                        value={item.quantity}
                        onChange={(event) =>
                          updateQuantity(
                            item.product_id,
                            Number(event.target.value),
                          )
                        }
                        className="h-9 min-w-0 flex-1 rounded-xl border border-[#dfe4dc] px-3 text-center text-sm outline-none focus:border-[#1f6a3a]"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(
                            item.product_id,
                            item.quantity + (["kg", "litro", "l", "lt"].includes(item.unit.toLowerCase()) ? 0.1 : 1),
                          )
                        }
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#dfe4dc]"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="pb-1 text-right">
                    <p className="text-xs text-slate-400">
                      {money(item.unit_price)} / {item.unit}
                    </p>

                    <p className="mt-1 font-semibold">
                      {money(
                        item.quantity * item.unit_price,
                      )}
                    </p>
                  </div>
                </div>
              </article>
            ))}

            {cart.length === 0 && selectedOrders.length === 0 && (
              <div className="flex h-full min-h-64 flex-col items-center justify-center p-8 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#eef3ed] text-[#1f6a3a]">
                  <ShoppingBasket className="h-7 w-7" />
                </div>

                <p className="mt-4 font-medium">
                  Venta vacÃƒÂ­a
                </p>

                <p className="mt-1 text-sm text-slate-400">
                  Selecciona productos para comenzar.
                </p>
              </div>
            )}
          </div>

          <div className="border-t border-[#e6eae4] bg-white p-4">
            <div className="grid grid-cols-3 gap-2">
              {[
                {
                  value: "cash",
                  label: "Efectivo",
                  icon: Banknote,
                },
                {
                  value: "card",
                  label: "Tarjeta",
                  icon: CreditCard,
                },
                {
                  value: "transfer",
                  label: "Transferencia",
                  icon: Smartphone,
                },
              ].map((method) => {
                const Icon = method.icon
                const active =
                  paymentMethod === method.value

                return (
                  <button
                    key={method.value}
                    type="button"
                    onClick={() =>
                      setPaymentMethod(
                        method.value as
                          | "cash"
                          | "card"
                          | "transfer",
                      )
                    }
                    className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-xs font-medium transition ${
                      active
                        ? "border-[#1f6a3a] bg-[#e8f3eb] text-[#1f6a3a]"
                        : "border-[#dfe4dc] text-slate-500"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    {method.label}
                  </button>
                )
              })}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-500">
                  Descuento
                </p>

                <Input
                  type="number"
                  min="0"
                  max={combinedSubtotal}
                  step="0.01"
                  value={discount}
                  onChange={(event) =>
                    setDiscount(event.target.value)
                  }
                  className="rounded-xl"
                />
              </div>

              {paymentMethod === "cash" && (
                <div>
                  <p className="mb-1.5 text-xs font-medium text-slate-500">
                    Recibido
                  </p>

                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={cashReceived}
                    onChange={(event) =>
                      setCashReceived(
                        event.target.value,
                      )
                    }
                    className="rounded-xl"
                  />
                </div>
              )}
            </div>

            <div className="mt-3 rounded-xl bg-[#f5f7f3] p-3">
              <div className="flex justify-between text-sm text-slate-500">
                <span>Subtotal</span>
                <span>{money(combinedSubtotal)}</span>
              </div>

              <div className="mt-2 flex justify-between text-sm text-slate-500">
                <span>Descuento</span>
                <span>-{money(discountAmount)}</span>
              </div>

              <div className="mt-3 flex items-end justify-between border-t border-[#dfe4dc] pt-3">
                <span className="font-medium">
                  Total
                </span>

                <span className="text-3xl font-semibold tracking-tight text-[#172018]">
                  {money(total)}
                </span>
              </div>

              {paymentMethod === "cash" && (
                <div className="mt-3 flex justify-between rounded-xl bg-white px-3 py-2 text-sm">
                  <span className="text-slate-500">
                    Cambio
                  </span>

                  <span className="font-semibold text-[#1f6a3a]">
                    {money(change)}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => void completeSale()}
              disabled={
                submitting || cart.length === 0
              }
              className="mt-4 flex h-14 w-full items-center justify-center gap-3 rounded-2xl bg-[#102019] text-sm font-semibold text-white transition hover:bg-[#174f2d] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Zap className="h-5 w-5" />
              )}

              Cobrar {money(total)}

              <span className="ml-auto mr-4 rounded-lg bg-white/10 px-2 py-1 text-[10px]">
                F8
              </span>
            </button>
          </div>
        </section>
      </div>

      {lastSale && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm print:static print:block print:bg-white print:p-0">
          <section className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-[24px] bg-white p-6 text-black shadow-2xl print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:p-0">
            <div className="mb-4 flex justify-end print:hidden">
              <button
                type="button"
                onClick={() => setLastSale(null)}
                className="rounded-xl border border-[#dfe4dc] p-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <TicketBranding settings={settings} />

            <div className="my-5 border-y border-dashed border-black py-3 text-sm">
              <p>Ticket: {lastSale.ticket_number}</p>
              <p>Venta: {lastSale.folio}</p>
              <p>
                Fecha:{" "}
                {new Date(
                  lastSale.sold_at,
                ).toLocaleString("es-MX")}
              </p>
            </div>

            <div className="space-y-3 text-sm">
              {lastSaleItems.map((item) => (
                <div key={item.product_id}>
                  <p className="font-medium">
                    {item.name}
                  </p>

                  <div className="flex justify-between">
                    <span>
                      {formatQuantity(item.quantity)}{" "}
                      {item.unit} Ãƒâ€”{" "}
                      {money(item.unit_price)}
                    </span>

                    <span>
                      {money(
                        item.quantity *
                          item.unit_price,
                      )}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="my-5 space-y-2 border-y border-dashed border-black py-3 text-sm">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{money(lastSale.subtotal)}</span>
              </div>

              <div className="flex justify-between">
                <span>Descuento</span>
                <span>-{money(lastSale.discount)}</span>
              </div>

              <div className="flex justify-between text-lg font-semibold">
                <span>Total</span>
                <span>{money(lastSale.total)}</span>
              </div>
            </div>

            <TicketFooter settings={settings} />

            <button
              type="button"
              onClick={() => window.print()}
              className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#102019] text-sm font-semibold text-white print:hidden"
            >
              <Printer className="h-4 w-4" />
              Imprimir ticket
            </button>
          </section>
        </div>
      )}
    </AppShell>
  )
}
