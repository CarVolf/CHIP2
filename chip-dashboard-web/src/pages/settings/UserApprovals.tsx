import { ArrowPath, CheckCircle, Users, XCircle } from "@medusajs/icons"
import { Table, Text, Tooltip, toast, usePrompt } from "@medusajs/ui"
import { Button, IconButton, Select } from "@/components/controls"
import { useState } from "react"
import { Card, EmptyState, ErrorState, Segmented, SkeletonBlock } from "@/components/ui"
import { ApiError, useAdminUsers, useAuthOptions, useMe, useReviewUser } from "@/lib/api"
import type { User, UserStatus } from "@/lib/types"

const TABS: { value: UserStatus; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "rejected", label: "Rejected" },
]
const STATUS_COLOR: Record<UserStatus, string> = {
  pending: "var(--tag-orange-icon)",
  active: "var(--tag-green-icon)",
  inactive: "var(--fg-muted)",
  rejected: "var(--tag-red-icon)",
}

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" })

/** Settings → User approvals: State Admins review and manage dashboard accounts. */
export function UserApprovals() {
  const { data: me } = useMe()
  if (me && (me.role !== "State Admin" || me.status !== "active"))
    return (
      <Card>
        <EmptyState icon={<Users />} title="Only State Admins manage users">
          Ask your State Admin if you need an account approved, changed or deactivated.
        </EmptyState>
      </Card>
    )
  return <AdminUsers me={me} />
}

function AdminUsers({ me }: { me: User | null | undefined }) {
  const [tab, setTab] = useState<UserStatus>("pending")
  const { data, error, refetch, isPending, isFetching } = useAdminUsers(tab)
  const pending = useAdminUsers("pending")
  const pendingCount = pending.data?.users.length

  return (
    <div className="flex flex-col gap-3">
      <Card className="flex flex-wrap items-center justify-between gap-3 px-3 py-3">
        <div>
          <Text weight="plus" className="text-[16px]">
            User approvals
          </Text>
          <Text size="small" className="text-ui-fg-subtle">
            Review registration requests for your state and manage who can sign in.
          </Text>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Account status"
            options={TABS.map((t) => ({ value: t.value, label: t.value === "pending" && pendingCount ? `${t.label} (${pendingCount})` : t.label }))}
            value={tab}
            onChange={setTab}
          />
          <Tooltip content="Refresh">
            <IconButton
              size="small"
              aria-label="Refresh list"
              onClick={() => {
                refetch()
                pending.refetch()
              }}
              isLoading={isFetching}
            >
              <ArrowPath />
            </IconButton>
          </Tooltip>
        </div>
      </Card>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : isPending || !data ? (
          <div className="flex flex-col gap-2 p-3">{[0, 1, 2].map((i) => <SkeletonBlock key={i} className="h-12" />)}</div>
        ) : data.users.length === 0 ? (
          <EmptyState icon={<Users />} title={tab === "pending" ? "No requests waiting" : `No ${tab} accounts`}>
            {tab === "pending" ? "New registrations for your state will appear here for approval." : undefined}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.HeaderCell>Name</Table.HeaderCell>
                  <Table.HeaderCell>Role</Table.HeaderCell>
                  <Table.HeaderCell>District</Table.HeaderCell>
                  <Table.HeaderCell>Employee ID · Mobile</Table.HeaderCell>
                  <Table.HeaderCell className="whitespace-nowrap">{tab === "active" ? "Last sign-in" : "Requested"}</Table.HeaderCell>
                  <Table.HeaderCell className="text-right">Actions</Table.HeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {data.users.map((u) => (
                  <UserRow key={u.id} u={u} self={u.id === me?.id} />
                ))}
              </Table.Body>
            </Table>
          </div>
        )}
      </Card>
    </div>
  )
}

function UserRow({ u, self }: { u: User; self: boolean }) {
  const roles = useAuthOptions().data?.roles ?? []
  const review = useReviewUser()
  const prompt = usePrompt()
  const [role, setRole] = useState(u.role)

  const act = async (status: UserStatus, verb: string) => {
    if (status !== "active") {
      const ok = await prompt({
        title: `${verb} ${u.name}?`,
        description:
          status === "rejected"
            ? "They won't be able to sign in. You can approve them later from the Rejected tab."
            : "They'll be signed out straight away and won't be able to sign in until reactivated.",
        confirmText: verb,
        cancelText: "Cancel",
      })
      if (!ok) return
    }
    review.mutate(
      { id: u.id, status, role: status === "active" ? role : undefined },
      {
        onSuccess: () => toast.success(`${u.name}: ${status === "active" ? "approved" : status}`),
        onError: (e) => toast.error("Couldn't update the account", { description: e instanceof ApiError ? e.message : undefined }),
      },
    )
  }

  const when = u.status === "active" ? (u.lastLoginAt ? dateFmt.format(new Date(u.lastLoginAt)) : "Never") : dateFmt.format(new Date(u.createdAt))

  return (
    <Table.Row>
      <Table.Cell>
        <div className="flex items-center gap-2">
          <span className="size-2 shrink-0 rounded-full" style={{ background: STATUS_COLOR[u.status] }} aria-label={u.status} />
          <div className="min-w-0">
            <div className="truncate font-medium">
              {u.name}
              {self && <span className="text-ui-fg-muted ml-1 font-normal">(you)</span>}
            </div>
            <div className="text-ui-fg-muted truncate text-xs">{u.email}</div>
          </div>
        </div>
      </Table.Cell>
      <Table.Cell>
        {u.status === "pending" ? (
          <Select size="small" value={role} onValueChange={setRole}>
            <Select.Trigger className="min-w-[160px]" aria-label={`Role for ${u.name}`}>
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              {roles.map((r) => (
                <Select.Item key={r} value={r}>
                  {r}
                </Select.Item>
              ))}
            </Select.Content>
          </Select>
        ) : (
          u.role
        )}
      </Table.Cell>
      <Table.Cell>{u.district || <span className="text-ui-fg-muted">State level</span>}</Table.Cell>
      <Table.Cell className="tabular whitespace-nowrap">
        <div>{u.employeeId}</div>
        <div className="text-ui-fg-muted text-xs">{u.mobile.replace(/(\d{5})(\d{5})/, "$1 $2")}</div>
      </Table.Cell>
      <Table.Cell className="tabular whitespace-nowrap">{when}</Table.Cell>
      <Table.Cell className="text-right">
        {self ? null : u.status === "pending" ? (
          <div className="flex justify-end gap-2">
            <Button size="small" variant="secondary" onClick={() => act("rejected", "Reject")} disabled={review.isPending}>
              <XCircle className="text-ui-fg-error" />
              Reject
            </Button>
            <Button size="small" onClick={() => act("active", "Approve")} isLoading={review.isPending}>
              <CheckCircle />
              Approve
            </Button>
          </div>
        ) : u.status === "active" ? (
          <Button size="small" variant="secondary" onClick={() => act("inactive", "Deactivate")} isLoading={review.isPending}>
            Deactivate
          </Button>
        ) : (
          <Button size="small" variant="secondary" onClick={() => act("active", "Reactivate")} isLoading={review.isPending}>
            {u.status === "rejected" ? "Approve" : "Reactivate"}
          </Button>
        )}
      </Table.Cell>
    </Table.Row>
  )
}

