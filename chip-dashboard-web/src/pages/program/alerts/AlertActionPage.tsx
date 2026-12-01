import { XMark, XMarkMini } from "@medusajs/icons"
import { Badge, FocusModal, Label, Text, Textarea, toast } from "@medusajs/ui"
import { Button, IconButton, Input, Select } from "@/components/controls"
import { useMemo, useState, type FormEvent } from "react"
import { useNavigate, useSearchParams } from "react-router"
import { ErrorState, SkeletonBlock } from "@/components/ui"
import { ApiError, useActionOptions, useCreateAction, useMeta } from "@/lib/api"
import type { GeoLevel } from "@/lib/types"
import { useProgramCtx } from "../ProgramLayout"

const LEVELS: GeoLevel[] = ["State", "Division", "District", "Taluk", "Block", "PHC"]
const todayISO = () => new Date().toISOString().slice(0, 10)
const yearEnd = () => `${new Date().getFullYear()}-12-31`

export type ActionTarget = { name: string; level: GeoLevel; value: string; indicator: string }

/**
 * Deep-link route (/action?name=&level=&value=&indicator=&from=): opens the
 * Initiate action modal and, when closed, returns to the drill-down it came
 * from (or the previous page). In-app buttons open the modal directly.
 */
export function AlertActionPage() {
  const { state, program } = useProgramCtx()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { data: meta } = useMeta()
  const stateName = meta?.states.find((s) => s.key === state)?.name ?? "State"
  const levelParam = params.get("level") as GeoLevel | null
  const from = params.get("from")
  const target: ActionTarget = {
    name: params.get("name") || stateName,
    level: levelParam && LEVELS.includes(levelParam) ? levelParam : "State",
    value: params.get("value") || "—",
    indicator: params.get("indicator") || program.alertGroups[0]?.items[0]?.indicator || program.label,
  }
  const close = () => (from ? navigate(`../alerts/${from}`, { relative: "path" }) : navigate(-1))
  return <InitiateActionModal target={target} onClose={close} />
}

/** "Initiate action" form in a centred modal (prototype: isAction). Render it only while open. */
export function InitiateActionModal({ target, onClose }: { target: ActionTarget | null; onClose: () => void }) {
  return (
    <FocusModal open={!!target} onOpenChange={(o) => !o && onClose()}>
      <FocusModal.Content
        overlayProps={{ className: "z-50" }}
        className="inset-0 z-50 m-auto h-fit max-h-[calc(100dvh-24px)] w-[calc(100vw-24px)] max-w-[640px] rounded-md"
      >
        {target && <ActionForm target={target} onDone={onClose} />}
      </FocusModal.Content>
    </FocusModal>
  )
}

function ActionForm({ target: geo, onDone }: { target: ActionTarget; onDone: () => void }) {
  const { state, program } = useProgramCtx()
  const options = useActionOptions()
  const create = useCreateAction(state)
  const { indicator } = geo
  const geography = { name: geo.name, level: geo.level, value: geo.value }

  const [initiatedOn, setInitiatedOn] = useState(todayISO)
  const [expectedBy, setExpectedBy] = useState(yearEnd)
  const [target, setTarget] = useState("")
  const [responsible, setResponsible] = useState("")
  const [types, setTypes] = useState<string[]>(["Data quality improvement"])
  const [otherText, setOtherText] = useState("")
  const [touched, setTouched] = useState(false)

  const serverFields = create.error instanceof ApiError ? create.error.fields ?? {} : {}
  const errors = useMemo(() => {
    const e: Record<string, string> = {}
    if (!responsible) e.responsible = "Choose who is responsible"
    if (types.length === 0) e.types = "Add at least one type of action"
    if (types.includes("Other") && !otherText.trim()) e.otherText = "Describe the other action"
    if (!initiatedOn) e.initiatedOn = "Pick a date"
    if (!expectedBy) e.expectedBy = "Pick a date"
    else if (initiatedOn && expectedBy < initiatedOn) e.expectedBy = "Must be on or after the date of initiation"
    return e
  }, [responsible, types, otherText, initiatedOn, expectedBy])

  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    setTouched(true)
    if (Object.keys(errors).length) return
    create.mutate(
      { program: program.key, indicator, geography, initiatedOn, expectedBy, target, responsible, types, otherText: types.includes("Other") ? otherText : "" },
      {
        onSuccess: () => {
          toast.success("Action initiated", { description: `${geography.name} · assigned to ${responsible}` })
          onDone()
        },
        onError: (err) => {
          if (!(err instanceof ApiError && err.fields)) toast.error("Couldn't save the action", { description: err.message })
        },
      },
    )
  }

  // Client-side errors after the first submit; server errors as soon as they arrive.
  const show = (k: string) => serverFields[k] ?? (touched ? errors[k] : undefined)
  const typeOptions = options.data?.types ?? []

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="border-ui-border-base flex items-start justify-between gap-3 border-b px-3 py-3">
        <div className="min-w-0">
          <FocusModal.Title asChild>
            <Text weight="plus" className="text-[18px]">
              Initiate action
            </Text>
          </FocusModal.Title>
          <FocusModal.Description className="text-ui-fg-subtle txt-small">Create an action for field staff to flag the severity of this indicator</FocusModal.Description>
        </div>
        <FocusModal.Close asChild>
          <IconButton type="button" size="small" variant="transparent" aria-label="Close">
            <XMark />
          </IconButton>
        </FocusModal.Close>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <dl className="bg-ui-bg-subtle mx-3 mt-3 grid grid-cols-2 gap-x-6 gap-y-3 rounded-md px-3 py-3">
          {[
            ["Indicator", indicator],
            ["Geography", geography.name],
            ["Level", geography.level],
            ["Current value", geography.value],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-ui-fg-muted text-[11px] uppercase tracking-wide">{k}</dt>
              <dd className="text-[13px] font-medium">{v}</dd>
            </div>
          ))}
        </dl>

        {options.error ? (
          <ErrorState error={options.error} onRetry={() => options.refetch()} />
        ) : !options.data ? (
          <SkeletonBlock className="m-3 h-48" />
        ) : (
          <div className="grid grid-cols-1 gap-3 px-3 py-3 md:grid-cols-2">
            <Field id="initiatedOn" label="Date of initiation" error={show("initiatedOn")}>
              <Input id="initiatedOn" type="date" value={initiatedOn} onChange={(e) => setInitiatedOn(e.target.value)} aria-invalid={!!show("initiatedOn")} />
            </Field>
            <Field id="expectedBy" label="Expected completion" error={show("expectedBy")}>
              <Input id="expectedBy" type="date" min={initiatedOn} value={expectedBy} onChange={(e) => setExpectedBy(e.target.value)} aria-invalid={!!show("expectedBy")} />
            </Field>
            <Field id="target" label="Target value" hint="Optional, e.g. 80%">
              <Input id="target" placeholder="Enter target value" maxLength={40} value={target} onChange={(e) => setTarget(e.target.value)} />
            </Field>
            <Field id="responsible" label="Who is responsible" error={show("responsible")}>
              <Select value={responsible} onValueChange={setResponsible}>
                <Select.Trigger id="responsible" aria-invalid={!!show("responsible")}>
                  <Select.Value placeholder="Select responsible" />
                </Select.Trigger>
                <Select.Content className="z-50">
                  {options.data.responsible.map((r) => (
                    <Select.Item key={r} value={r}>
                      {r}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
            </Field>
            <Field id="type" label="Type of action" error={show("types")}>
              <Select value="" onValueChange={(v) => !types.includes(v) && setTypes([...types, v])}>
                <Select.Trigger id="type" aria-invalid={!!show("types")}>
                  <Select.Value placeholder="Select action" />
                </Select.Trigger>
                <Select.Content className="z-50">
                  {typeOptions.map((t) => (
                    <Select.Item key={t} value={t} disabled={types.includes(t)}>
                      {t}
                      {types.includes(t) ? " · added" : ""}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
              {types.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Selected action types">
                  {types.map((t) => (
                    <li key={t}>
                      <Badge size="small" color="blue" className="gap-1 pr-0.5">
                        {t}
                        <IconButton type="button" size="2xsmall" variant="transparent" onClick={() => setTypes(types.filter((x) => x !== t))} aria-label={`Remove ${t}`}>
                          <XMarkMini />
                        </IconButton>
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Field>
            {types.includes("Other") && (
              <Field id="otherText" label="Describe the other action" error={show("otherText")}>
                <Textarea id="otherText" maxLength={500} rows={3} value={otherText} onChange={(e) => setOtherText(e.target.value)} aria-invalid={!!show("otherText")} />
              </Field>
            )}
          </div>
        )}
      </div>

      <div className="bg-ui-bg-subtle border-ui-border-base flex justify-end gap-2 border-t px-3 py-3">
        <FocusModal.Close asChild>
          <Button type="button" variant="secondary" size="small">
            Cancel
          </Button>
        </FocusModal.Close>
        <Button type="submit" size="small" isLoading={create.isPending} disabled={!options.data}>
          Initiate action
        </Button>
      </div>
    </form>
  )
}

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} size="small" weight="plus">
        {label}
        {hint && <span className="text-ui-fg-muted ml-1 font-normal">{hint}</span>}
      </Label>
      {children}
      {error && (
        <Text size="xsmall" className="text-ui-fg-error" role="alert">
          {error}
        </Text>
      )}
    </div>
  )
}
