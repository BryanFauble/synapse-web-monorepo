import { ConfirmationDialog } from '@/components/ConfirmationDialog/ConfirmationDialog'
import ColumnHeader from '@/components/TanStackTable/ColumnHeader'
import StyledTanStackTable from '@/components/TanStackTable/StyledTanStackTable'
import {
  useGetTaskExecutorConsents,
  useRevokeTaskExecutorConsent,
} from '@/synapse-queries/curation/task/useTaskExecutorConsent'
import { useGetCurrentUserProfile } from '@/synapse-queries/user/useUserBundle'
import { formatOptionalDate } from '@/utils/functions/DateFormatter'
import { Alert, Button, Skeleton, Stack, Typography } from '@mui/material'
import {
  CurationTask,
  instanceOfExternalExecutionTaskProperties,
  instanceOfUploadTaskProperties,
  TaskExecutorConsent,
} from '@sage-bionetworks/synapse-client'
import {
  createColumnHelper,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table'
import { useState } from 'react'
import {
  CONSENT_EXPIRY_WARNING_DAYS,
  getConsentExpiresInMessage,
  getDerivedConsentMessage,
  KEEP_CONSENT_LABEL,
  NO_TASK_EXECUTOR_CONSENTS_MESSAGE,
  REVOKE_CONSENT_DIALOG_TITLE,
  REVOKE_CONSENT_LABEL,
  REVOKE_CONSENT_WARNING,
  TASK_EXECUTOR_CONSENT_FIELD_LABELS,
  TASK_EXECUTOR_CONSENTS_LOAD_ERROR_TITLE,
  TASK_EXECUTOR_CONSENTS_TITLE,
} from '../utils/constants'

const DAY_MS = 24 * 60 * 60 * 1000
const EMPTY_CONSENTS: TaskExecutorConsent[] = []

const columnHelper = createColumnHelper<TaskExecutorConsent>()

const columns = [
  columnHelper.accessor('executorId', {
    header: props => (
      <ColumnHeader
        {...props}
        title={TASK_EXECUTOR_CONSENT_FIELD_LABELS.executorId}
      />
    ),
    cell: ({ row, getValue }) => (
      <Stack>
        {getValue()}
        {row.original.sourceTaskId != null && (
          <Typography variant="smallText1" sx={{ color: 'text.secondary' }}>
            {getDerivedConsentMessage(row.original.sourceTaskId)}
          </Typography>
        )}
      </Stack>
    ),
    enableColumnFilter: false,
  }),
  columnHelper.accessor('grantedOn', {
    header: props => (
      <ColumnHeader
        {...props}
        title={TASK_EXECUTOR_CONSENT_FIELD_LABELS.grantedOn}
      />
    ),
    cell: ({ getValue }) => formatOptionalDate(getValue()),
    enableColumnFilter: false,
  }),
  columnHelper.accessor('expiresOn', {
    header: props => (
      <ColumnHeader
        {...props}
        title={TASK_EXECUTOR_CONSENT_FIELD_LABELS.expiresOn}
      />
    ),
    cell: ({ getValue }) => {
      const expiresOn = getValue()
      const daysLeft = expiresOn
        ? Math.ceil((Date.parse(expiresOn) - Date.now()) / DAY_MS)
        : undefined
      return (
        <Stack>
          {formatOptionalDate(expiresOn)}
          {daysLeft != null && daysLeft <= CONSENT_EXPIRY_WARNING_DAYS && (
            <Typography variant="smallText1" sx={{ color: 'warning.main' }}>
              {getConsentExpiresInMessage(daysLeft)}
            </Typography>
          )}
        </Stack>
      )
    },
    enableColumnFilter: false,
  }),
]

function getRunAsPrincipalId(task: CurationTask | undefined) {
  const properties = task?.taskProperties
  if (
    properties != null &&
    (instanceOfUploadTaskProperties(properties) ||
      instanceOfExternalExecutionTaskProperties(properties))
  ) {
    return properties.runAsPrincipalId
  }
  return undefined
}

/** Revokes the task's consents once the run-as user confirms, which stops the runs they allowed at once. */
function RevokeConsentButton(props: { taskId: number }) {
  const { taskId } = props
  const [isConfirming, setIsConfirming] = useState(false)
  const {
    mutate: revokeConsent,
    isPending,
    error,
    reset,
  } = useRevokeTaskExecutorConsent({ onSuccess: () => setIsConfirming(false) })

  return (
    <>
      <Button
        variant="outlined"
        color="error"
        sx={{ ml: 'auto' }}
        onClick={() => {
          reset()
          setIsConfirming(true)
        }}
      >
        {REVOKE_CONSENT_LABEL}
      </Button>
      <ConfirmationDialog
        open={isConfirming}
        title={REVOKE_CONSENT_DIALOG_TITLE}
        content={
          <Stack sx={{ gap: 2 }}>
            <Typography variant="body1">{REVOKE_CONSENT_WARNING}</Typography>
            {error && <Alert severity="error">{error.reason}</Alert>}
          </Stack>
        }
        confirmButtonProps={{
          children: REVOKE_CONSENT_LABEL,
          color: 'error',
          loading: isPending,
        }}
        cancelButtonProps={{ children: KEEP_CONSENT_LABEL }}
        onConfirm={() => revokeConsent(taskId)}
        onCancel={() => setIsConfirming(false)}
      />
    </>
  )
}

export type TaskExecutorConsentPanelProps = {
  taskId: number
  /** The task, once loaded, whose run-as user may revoke its consents. */
  task: CurationTask | undefined
}

/**
 * The consents bound to a task, one row per executor: when it was granted and when it expires, how
 * soon once {@link CONSENT_EXPIRY_WARNING_DAYS} or fewer days remain, and the task it derives from,
 * if any. The task's run-as user can revoke them.
 */
export default function TaskExecutorConsentPanel(
  props: TaskExecutorConsentPanelProps,
) {
  const { taskId, task } = props
  const { data, isLoading, error } = useGetTaskExecutorConsents(taskId)
  const { data: currentUserProfile } = useGetCurrentUserProfile()
  const runAsPrincipalId = getRunAsPrincipalId(task)
  const consents = data?.page ?? EMPTY_CONSENTS
  const canRevoke =
    consents.length > 0 &&
    runAsPrincipalId != null &&
    runAsPrincipalId.toString() === currentUserProfile?.ownerId
  const table = useReactTable({
    data: consents,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: consent => consent.executorId ?? '',
    enableSorting: false,
  })

  return (
    <Stack sx={{ gap: 1 }}>
      <Stack direction="row" sx={{ gap: 2, alignItems: 'center' }}>
        <Typography variant="headline3" component="h2">
          {TASK_EXECUTOR_CONSENTS_TITLE}
        </Typography>
        {canRevoke && <RevokeConsentButton taskId={taskId} />}
      </Stack>
      {isLoading && <Skeleton variant="rectangular" height={100} />}
      {error && (
        <Alert severity="error">
          <strong>{TASK_EXECUTOR_CONSENTS_LOAD_ERROR_TITLE}</strong>
          <br />
          {error.reason}
        </Alert>
      )}
      {data && consents.length === 0 && (
        <Typography variant="body1">
          {NO_TASK_EXECUTOR_CONSENTS_MESSAGE}
        </Typography>
      )}
      {consents.length > 0 && <StyledTanStackTable table={table} />}
    </Stack>
  )
}
