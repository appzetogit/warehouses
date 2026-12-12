import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Bot, Save, KeyRound, ImagePlus, AlertTriangle } from "lucide-react"
import { Link } from "react-router-dom"
import { adminAIAPI } from "@store/api"

const errorMessage = (e, fallback) => e?.response?.data?.message || e?.message || fallback

const FIELDS = [
  { key: "dailyUserMessageCap", label: "Daily messages per user", hint: "Per signed-in user (or visitor IP) per UTC day. 0 = unlimited.", min: 0 },
  { key: "monthlyTokenBudget", label: "Monthly token budget", hint: "For the whole platform. Once used up, the assistant switches itself off until next month. 0 = unlimited.", min: 0 },
  { key: "retentionDays", label: "Keep conversations for (days)", hint: "Older conversations are deleted automatically.", min: 1 },
  { key: "inputCostPer1M", label: "Input cost (USD per 1M tokens)", hint: "Only used for the cost estimate on the usage page.", min: 0, step: "0.01" },
  { key: "outputCostPer1M", label: "Output cost (USD per 1M tokens)", hint: "Only used for the cost estimate on the usage page.", min: 0, step: "0.01" },
]

const IMAGE_FIELDS = [
  { key: "sellerDailyImageCap", label: "AI images per seller per day", hint: "Enhance uses 1, Mannequin shots use 3. Resets at midnight UTC. 0 = unlimited.", min: 0 },
  { key: "imageCostUsd", label: "Cost per image (USD)", hint: "Only used for the cost estimate on the usage page. Check Google's current pricing.", min: 0, step: "0.001" },
]

// Store billing: what stores pay for AI images, on their monthly subscription invoice.
const BILLING_FIELDS = [
  { key: "extraImagePrice", label: "Price per image (₹)", hint: "Charged for every image a store makes beyond its plan's included images. Added to the monthly subscription invoice (GST-inclusive).", min: 0, step: "0.01" },
  { key: "storeMonthlyImageCap", label: "Images per store per month", hint: "The most a store can make in a month. A store's own cap (on its seller page) overrides this. 0 = no cap.", min: 0 },
  { key: "includedImagesStarter", label: "Included images: Starter", hint: "Free each month on the Starter plan (and stores with no plan). 0 = none.", min: 0 },
  { key: "includedImagesGrowth", label: "Included images: Growth", hint: "Free each month on the Growth plan. 0 = none.", min: 0 },
  { key: "includedImagesPremium", label: "Included images: Premium", hint: "Free each month on the Premium plan. 0 = none.", min: 0 },
]

export default function AiSettings() {
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    adminAIAPI.getSettings()
      .then((res) => setForm(res?.data?.data || null))
      .catch((e) => toast.error(errorMessage(e, "Failed to load AI settings")))
  }, [])

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))

  const save = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const body = {
        enabled: form.enabled,
        searchLlmFallback: form.searchLlmFallback,
        imageStudioEnabled: form.imageStudioEnabled,
        imageModel: form.imageModel || "",
        ...Object.fromEntries(IMAGE_FIELDS.map((f) => [f.key, Number(form[f.key]) || 0])),
        ...Object.fromEntries(BILLING_FIELDS.map((f) => [f.key, Number(form[f.key]) || 0])),
        model: form.model || "",
        systemPromptAddendum: form.systemPromptAddendum || "",
        ...Object.fromEntries(FIELDS.map((f) => [f.key, Number(form[f.key]) || 0])),
      }
      const res = await adminAIAPI.updateSettings(body)
      setForm(res?.data?.data || form)
      toast.success("AI settings saved")
    } catch (err) {
      toast.error(errorMessage(err, "Could not save AI settings"))
    } finally {
      setSaving(false)
    }
  }

  if (!form) {
    return <div className="p-6 text-sm text-slate-500">Loading AI settings…</div>
  }

  return (
    <div className="p-4 md:p-6 max-w-3xl">
      <div className="flex items-center gap-2 mb-1">
        <Bot className="w-5 h-5 text-indigo-600" />
        <h1 className="text-xl font-bold text-slate-900">Shopping assistant settings</h1>
      </div>
      <p className="text-sm text-slate-500 mb-5">Controls the customer assistant and smart search. Changes apply within 30 seconds.</p>

      <div className={`mb-5 flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${form.apiKeyConfigured ? "border-green-200 bg-green-50 text-green-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
        <KeyRound className="w-4 h-4" />
        {form.apiKeyConfigured
          ? "A Gemini API key is configured on the server (GEMINI_API_KEY)."
          : "No Gemini API key on the server. The assistant answers from built-in rules only. Set GEMINI_API_KEY in the backend environment."}
      </div>

      <form onSubmit={save} className="space-y-5 bg-white rounded-xl border border-slate-200 p-5">
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="block text-sm font-semibold text-slate-800">Assistant enabled</span>
            <span className="block text-xs text-slate-500">When off, customers see a short notice instead of answers.</span>
          </span>
          <input type="checkbox" className="h-5 w-5" checked={Boolean(form.enabled)} onChange={(e) => set("enabled", e.target.checked)} />
        </label>

        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="block text-sm font-semibold text-slate-800">Smart search uses the model as a fallback</span>
            <span className="block text-xs text-slate-500">Only when the built-in parser recognises nothing in a query. Answers are cached for an hour.</span>
          </span>
          <input type="checkbox" className="h-5 w-5" checked={Boolean(form.searchLlmFallback)} onChange={(e) => set("searchLlmFallback", e.target.checked)} />
        </label>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1" htmlFor="ai-model">Model</label>
          <input
            id="ai-model"
            value={form.model || ""}
            onChange={(e) => set("model", e.target.value)}
            placeholder={form.effectiveModel || "gemini-3.8-flash"}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <p className="text-xs text-slate-500 mt-1">Leave blank to use the server default ({form.effectiveModel}).</p>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1" htmlFor="ai-addendum">Extra instructions for the assistant</label>
          <textarea
            id="ai-addendum"
            rows={4}
            maxLength={2000}
            value={form.systemPromptAddendum || ""}
            onChange={(e) => set("systemPromptAddendum", e.target.value)}
            placeholder="e.g. Mention free returns within 7 days on fashion items."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <p className="text-xs text-slate-500 mt-1">{(form.systemPromptAddendum || "").length}/2000. Added after the built-in instructions.</p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          {FIELDS.map((f) => (
            <div key={f.key}>
              <label className="block text-sm font-semibold text-slate-800 mb-1" htmlFor={`ai-${f.key}`}>{f.label}</label>
              <input
                id={`ai-${f.key}`}
                type="number"
                min={f.min}
                step={f.step || "1"}
                value={form[f.key] ?? ""}
                onChange={(e) => set(f.key, e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <p className="text-xs text-slate-500 mt-1">{f.hint}</p>
            </div>
          ))}
        </div>

        <div className="border-t border-slate-200 pt-5 space-y-4">
          <div className="flex items-center gap-2">
            <ImagePlus className="w-4 h-4 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900">AI images for sellers</h2>
          </div>
          <p className="text-xs text-slate-500 -mt-2">Sellers can enhance a product photo or turn it into mannequin shots from their item page.</p>

          {form.imageBillingRefusedAt && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Google refused the last image request ({new Date(form.imageBillingRefusedAt).toLocaleString()}) because the Gemini key has no image quota.
                Free-tier keys cannot generate images: turn on billing for this key&apos;s project in Google AI Studio. Sellers see &quot;not available yet&quot; until then.
              </span>
            </div>
          )}

          <label className="flex items-center justify-between gap-4">
            <span>
              <span className="block text-sm font-semibold text-slate-800">AI images enabled</span>
              <span className="block text-xs text-slate-500">The master switch. When off, no store sees the Enhance and Mannequin shots buttons. When on, each store still needs AI images switched on from its seller page.</span>
            </span>
            <input type="checkbox" className="h-5 w-5" checked={Boolean(form.imageStudioEnabled)} onChange={(e) => set("imageStudioEnabled", e.target.checked)} />
          </label>

          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1" htmlFor="ai-image-model">Image model</label>
            <input
              id="ai-image-model"
              value={form.imageModel || ""}
              onChange={(e) => set("imageModel", e.target.value)}
              placeholder={form.effectiveImageModel || "gemini-3.1-flash-image"}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <p className="text-xs text-slate-500 mt-1">Leave blank to use the server default ({form.effectiveImageModel}).</p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {IMAGE_FIELDS.map((f) => (
              <div key={f.key}>
                <label className="block text-sm font-semibold text-slate-800 mb-1" htmlFor={`ai-${f.key}`}>{f.label}</label>
                <input
                  id={`ai-${f.key}`}
                  type="number"
                  min={f.min}
                  step={f.step || "1"}
                  value={form[f.key] ?? ""}
                  onChange={(e) => set(f.key, e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <p className="text-xs text-slate-500 mt-1">{f.hint}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-slate-200 pt-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">Store billing for AI images</h2>
            <Link to="/admin/ai/store-usage" className="text-xs font-semibold text-indigo-600 hover:underline">Usage by store →</Link>
          </div>
          <p className="text-xs text-slate-500 -mt-2">AI is off for every store until you switch it on from the store's page (Sellers → store → AI). Only images actually produced are charged.</p>
          <div className="grid sm:grid-cols-2 gap-4">
            {BILLING_FIELDS.map((f) => (
              <div key={f.key}>
                <label className="block text-sm font-semibold text-slate-800 mb-1" htmlFor={`ai-${f.key}`}>{f.label}</label>
                <input
                  id={`ai-${f.key}`}
                  type="number"
                  min={f.min}
                  step={f.step || "1"}
                  value={form[f.key] ?? ""}
                  onChange={(e) => set(f.key, e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <p className="text-xs text-slate-500 mt-1">{f.hint}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            <Save className="w-4 h-4" /> {saving ? "Saving…" : "Save settings"}
          </button>
        </div>
      </form>
    </div>
  )
}
