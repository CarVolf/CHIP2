import { ArrowPath, ChevronLeftMini, ChevronRightMini, Target } from "@medusajs/icons"
import { StatusBadge, Table, Text, Tooltip } from "@medusajs/ui"
import { useMemo, useState } from "react"
import { useParams } from "react-router"
import { IconButton, Input, Select } from "@/components/controls"
import { usePageHeader } from "@/components/layout/AppShell"
import { Card, EmptyState, ErrorState, Segmented, SkeletonBlock } from "@/components/ui"
import { MAX_ACTIONS, useActions, useMeta } from "@/lib/api"
import { formatLongDate, localToday } from "@/lib/format"
import type { Action } from "@/lib/types"

const PAGE = 15
const ALL = "all"
type View = "all" | "overdue"

const isOverdue = (a: Action, today: string) => a.status === "open" && a.expectedBy < today
const raisedFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" })

/** Actions raised from critical alerts and district tables, soonest due first. Read-only for now. */
export function ActionTrackerPage() {
  const { state = "" } = useParams()
  const { data: meta } = useMeta()
  const { data, error, refetch, isFetching } = useActions(state, { refetchOnMount: "always" })
  const stateName = meta?.states.find((s) => s.key === state)?.name
  usePageHeader("Action Tracker", stateName && `Actions raised in ${stateName}`)

  const [view, setView] = useState<View>("all")
  const [program, setProgram] = useState(ALL)
  const [q, setQ] = useState("")
  const [page, setPage] = useState(0)
  /** Any filter change goes back to the first page. */
  const filter = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setPage(0)
  }

  const today = localToday()
  const programName = (key: string) => meta?.programs.find((p) => p.key === key)?.name ?? key
  const overdue = data?.filter((a) => isOverdue(a, today)).length ?? 0

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (data ?? [])
      .filter(
        (a) =>
          (view === "all" || isOverdue(a, today)) &&
          (program === ALL || a.program === program) &&
          (!needle || [a.indicator, a.geography.name, a.responsible, a.createdBy.name].some((s) => s.toLowerCase().includes(needle))),
      )
      .sort((a, b) => a.expectedBy.localeCompare(b.expectedBy) || b.createdAt.localeCompare(a.createdAt))
  }, [data, view, program, q, today])

  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const p = Math.min(page, pages - 1)

  return (
    <div className="flex flex-col gap-3">
      <Card className="flex flex-wrap items-center gap-2 px-3 py-3">
        <Segmented
          label="Show"
          options={[
            { value: "all", label: "All" },
            { value: "overdue", label: overdue ? `Overdue (${overdue})` : "Overdue" },
          ]}
          value={view}
          onChange={filter<View>(setView)}
        />
        <div className="w-[200px]">
          <Select value={program} onValueChange={filter(setProgram)}>
            <Select.Trigger aria-label="Programme">
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              <Select.Item value={ALL}>All programmes</Select.Item>
              {meta?.programs.map((x) => (
                <Select.Item key={x.key} value={x.key}>
                  {x.name}
                </Select.Item>
              ))}
            </Select.Content>
          </Select>
        </div>
        <div className="min-w-[200px] max-w-sm flex-1">
          <Input type="search" placeholder="Search indicator, place or person" aria-label="Search actions" value={q} onChange={(e) => filter(setQ)(e.target.value)} />
        </div>
        <Tooltip content="Refresh">
          <IconButton size="small" className="ml-auto" aria-label="Refresh list" onClick={() => refetch()} isLoading={isFetching}>
            <ArrowPath />
          </IconButton>
        </Tooltip>
      </Card>

      <Card>
        {error && !data ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : !data ? (
          <div className="flex flex-col gap-2 p-3">
            {[0, 1, 2, 3].map((i) => (
              <SkeletonBlock key={i} className="h-12" />
            ))}
          </div>
        ) : data.length === 0 ? (
          <EmptyState icon={<Target />} title="No actions yet">
            Open a programme's Critical Alerts, choose a place and select Initiate action. It will be listed here.
          </EmptyState>
        ) : rows.length === 0 ? (
          <EmptyState icon={<Target />} title={view === "overdue" && !q.trim() && program === ALL ? "Nothing is overdue" : "No actions match these filters"} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell>Status</Table.HeaderCell>
                    <Table.HeaderCell>Due</Table.HeaderCell>
                    <Table.HeaderCell>Indicator</Table.HeaderCell>
                    <Table.HeaderCell>Geography</Table.HeaderCell>
                    <Table.HeaderCell>Responsible · Action</Table.HeaderCell>
                    <Table.HeaderCell>Raised by</Table.HeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {rows.slice(p * PAGE, p * PAGE + PAGE).map((a) => (
                    <ActionRow key={a.id} a={a} program={programName(a.program)} overdue={isOverdue(a, today)} />
                  ))}
                </Table.Body>
              </Table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-3">
              <Text size="xsmall" className="text-ui-fg-subtle tabular">
                {p * PAGE + 1}–{Math.min(rows.length, p * PAGE + PAGE)} of {rows.length} · soonest due first
                {data.length >= MAX_ACTIONS && ` · only the ${MAX_ACTIONS} most recently raised actions are loaded`}
              </Text>
              <div className="flex items-center gap-2">
                <Text size="xsmall" className="text-ui-fg-subtle tabular">
                  Page {p + 1} of {pages}
                </Text>
                <IconButton size="small" disabled={p === 0} onClick={() => setPage(p - 1)} aria-label="Previous page">
                  <ChevronLeftMini />
                </IconButton>
                <IconButton size="small" disabled={p >= pages - 1} onClick={() => setPage(p + 1)} aria-label="Next page">
                  <ChevronRightMini />
                </IconButton>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  )
}

function ActionRow({ a, program, overdue }: { a: Action; program: string; overdue: boolean }) {
  const types = a.types.map((t) => (t === "Other" && a.otherText ? `Other: ${a.otherText}` : t)).join(", ")
  return (
    <Table.Row>
      <Table.Cell className="py-2">
        <StatusBadge color={overdue ? "red" : a.status === "open" ? "blue" : "grey"}>{overdue ? "Overdue" : a.status === "open" ? "Open" : a.status}</StatusBadge>
      </Table.Cell>
      <Table.Cell className="tabular whitespace-nowrap py-2">{formatLongDate(a.expectedBy)}</Table.Cell>
      <Table.Cell className="py-2">
        <TwoLines main={a.indicator} sub={program} />
      </Table.Cell>
      <Table.Cell className="py-2">
        <TwoLines main={a.geography.name} sub={[a.geography.level, a.geography.value && `was ${a.geography.value}`, a.target && `target ${a.target}`].filter(Boolean).join(" · ")} />
      </Table.Cell>
      <Table.Cell className="py-2">
        <TwoLines main={a.responsible} sub={types} />
      </Table.Cell>
      <Table.Cell className="py-2">
        <TwoLines main={a.createdBy.name} sub={raisedFmt.format(new Date(a.createdAt))} />
      </Table.Cell>
    </Table.Row>
  )
}

function TwoLines({ main, sub }: { main: string; sub: string }) {
  return (
    <div className="max-w-[200px] 2xl:max-w-[320px]">
      <div className="truncate font-medium" title={main}>
        {main}
      </div>
      <div className="text-ui-fg-muted truncate text-xs" title={sub}>
        {sub}
      </div>
    </div>
  )
}
