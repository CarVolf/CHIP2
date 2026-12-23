import { ArrowPath, ChevronLeftMini, ChevronRightMini, Target } from "@medusajs/icons"
import { StatusBadge, Table, Text, Tooltip, toast } from "@medusajs/ui"
import { useMemo, useState } from "react"
import { useParams } from "react-router"
import { Button, IconButton, Input, Select } from "@/components/controls"
import { usePageHeader } from "@/components/layout/AppShell"
import { Card, EmptyState, ErrorState, Segmented, SkeletonBlock } from "@/components/ui"
import { MAX_ACTIONS, useActions, useMe, useMeta, useSetActionStatus } from "@/lib/api"
import { formatLongDate, localToday } from "@/lib/format"
import { isAdmin } from "@/pages/settings/SettingsPage"
import type { Action, User } from "@/lib/types"

const PAGE = 15
const ALL = "all"
type View = "open" | "overdue" | "done"

const isOverdue = (a: Action, today: string) => a.status === "open" && a.expectedBy < today
const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" })

const inView = (a: Action, view: View, today: string) => (view === "overdue" ? isOverdue(a, today) : a.status === view)
/** Same rule as the API: the person who raised it, or a State Admin. */
const canChange = (a: Action, me: User | null | undefined) => !!me && (a.createdBy.id === me.id || isAdmin(me))

/** Actions raised from critical alerts and district tables: open ones soonest due first, done ones latest first. */
export function ActionTrackerPage() {
  const { state = "" } = useParams()
  const { data: meta } = useMeta()
  const { data: me } = useMe()
  const { data, error, refetch, isFetching } = useActions(state, { refetchOnMount: "always" })
  const stateName = meta?.states.find((s) => s.key === state)?.name
  usePageHeader("Action Tracker", stateName && `Actions raised in ${stateName}`)

  const [view, setView] = useState<View>("open")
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
          inView(a, view, today) &&
          (program === ALL || a.program === program) &&
          (!needle || [a.indicator, a.geography.name, a.responsible, a.createdBy.name].some((s) => s.toLowerCase().includes(needle))),
      )
      .sort((a, b) => (view === "done" ? (b.closedAt ?? "").localeCompare(a.closedAt ?? "") : 0) || a.expectedBy.localeCompare(b.expectedBy) || b.createdAt.localeCompare(a.createdAt))
  }, [data, view, program, q, today])

  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const p = Math.min(page, pages - 1)

  return (
    <div className="flex flex-col gap-3">
      <Card className="flex flex-wrap items-center gap-2 px-3 py-3">
        <Segmented
          label="Show"
          options={[
            { value: "open", label: "Open" },
            { value: "overdue", label: overdue ? `Overdue (${overdue})` : "Overdue" },
            { value: "done", label: "Done" },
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
          <EmptyState icon={<Target />} title={q.trim() || program !== ALL ? "No actions match these filters" : { open: "No open actions", overdue: "Nothing is overdue", done: "No actions are done yet" }[view]} />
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
                    <Table.HeaderCell>{view === "done" ? "Closed by" : "Raised by"}</Table.HeaderCell>
                    <Table.HeaderCell className="bg-ui-bg-subtle right-0 md:sticky" aria-label="Change status" />
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {rows.slice(p * PAGE, p * PAGE + PAGE).map((a) => (
                    <ActionRow key={a.id} a={a} program={programName(a.program)} overdue={isOverdue(a, today)} state={state} editable={canChange(a, me)} />
                  ))}
                </Table.Body>
              </Table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-3">
              <Text size="xsmall" className="text-ui-fg-subtle tabular">
                {p * PAGE + 1}–{Math.min(rows.length, p * PAGE + PAGE)} of {rows.length} · {view === "done" ? "latest first" : "soonest due first"}
                {data.length >= MAX_ACTIONS && ` · only ${MAX_ACTIONS} actions are loaded, open ones first`}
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

function ActionRow({ a, program, overdue, state, editable }: { a: Action; program: string; overdue: boolean; state: string; editable: boolean }) {
  const setStatus = useSetActionStatus(state)
  const done = a.status === "done"
  const change = () =>
    setStatus.mutate(
      { id: a.id, status: done ? "open" : "done" },
      {
        onSuccess: () => toast.success(done ? "Action reopened" : "Action marked as done", { description: `${a.indicator} · ${a.geography.name}` }),
        onError: (e) => toast.error("Couldn't update the action", { description: e.message }),
      },
    )
  const types = a.types.map((t) => (t === "Other" && a.otherText ? `Other: ${a.otherText}` : t)).join(", ")
  return (
    <Table.Row>
      <Table.Cell className="py-2">
        <StatusBadge color={done ? "green" : overdue ? "red" : "blue"}>{done ? "Done" : overdue ? "Overdue" : "Open"}</StatusBadge>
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
        {a.closedBy && a.closedAt ? (
          <TwoLines main={a.closedBy.name} sub={dateFmt.format(new Date(a.closedAt))} />
        ) : (
          <TwoLines main={a.createdBy.name} sub={dateFmt.format(new Date(a.createdAt))} />
        )}
      </Table.Cell>
      <Table.Cell className="bg-ui-bg-base right-0 py-2 text-right md:sticky">
        {editable && (
          <Button size="small" variant="secondary" className="whitespace-nowrap" onClick={change} isLoading={setStatus.isPending} aria-label={`${done ? "Reopen" : "Mark done"}: ${a.indicator}, ${a.geography.name}`}>
            {done ? "Reopen" : "Mark done"}
          </Button>
        )}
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
