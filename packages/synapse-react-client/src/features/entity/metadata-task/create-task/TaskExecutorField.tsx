import { TextField } from '@/components/TextField'
import { getTaskExecutorQuery } from '@/synapse-queries/curation/executor/useTaskExecutor'
import { getOAuthClientExchangePolicyQuery } from '@/synapse-queries/oauth/useOAuthClient'
import { useSynapseContext } from '@/utils/context/SynapseContext'
import { Alert, AlertTitle, Chip, Skeleton, Stack } from '@mui/material'
import { useDebouncedState } from '@react-hookz/web'
import {
  OAuthClientTokenExchangePolicy,
  SynapseClientError,
  TaskExecutorRegistration,
} from '@sage-bionetworks/synapse-client'
import { useQueries, UseQueryOptions } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import {
  getTaskExecutorNotFoundMessage,
  TASK_EXECUTOR_NO_EXCHANGE_POLICY_MESSAGE,
  TASK_EXECUTOR_SCOPES_LABEL,
} from '../utils/constants'

export const TASK_EXECUTOR_LOOKUP_DEBOUNCE_MS = 500

export type TaskExecutorInput = ReturnType<
  typeof useTaskExecutorInputs
>['inputs'][number]

/**
 * The state of a list of executor ID inputs, the registration each names, and the exchange policy of
 * that registration's OAuth client, which holds the executor's scopes. The registrations are looked
 * up once typing pauses, and an input reports only the registration of the ID currently entered,
 * together with its policy, or null when its client has none. Each input has an `id` that stays the
 * same while inputs before it are removed.
 */
export function useTaskExecutorInputs(initialExecutorIds: string[]) {
  const synapseContext = useSynapseContext()
  const nextId = useRef(initialExecutorIds.length)
  const [entries, setEntries] = useState(() =>
    initialExecutorIds.map((executorId, id) => ({ id, executorId })),
  )
  const executorIds = entries.map(entry => entry.executorId)
  const [lookupIds, setLookupIds] = useDebouncedState(
    initialExecutorIds.map(id => id.trim()),
    TASK_EXECUTOR_LOOKUP_DEBOUNCE_MS,
  )
  // The consent text quotes the registrations and their clients' scopes, so both are fetched afresh, not read from the cache
  const lookups = useQueries({
    queries: lookupIds.map(
      (
        lookupId,
      ): UseQueryOptions<TaskExecutorRegistration, SynapseClientError> => ({
        ...getTaskExecutorQuery(lookupId, synapseContext),
        enabled: lookupId !== '',
        staleTime: 0,
      }),
    ),
  })
  const registrations = executorIds.map((executorId, index) =>
    lookupIds[index] === executorId.trim() ? lookups[index].data : undefined,
  )
  const policyLookups = useQueries({
    queries: registrations.map(
      (
        registration,
      ): UseQueryOptions<
        OAuthClientTokenExchangePolicy | null,
        SynapseClientError
      > => ({
        ...getOAuthClientExchangePolicyQuery(
          registration?.oauthClientId ?? '',
          synapseContext,
        ),
        enabled: registration?.oauthClientId != null,
        staleTime: 0,
      }),
    ),
  })

  function updateEntries(updated: typeof entries) {
    setEntries(updated)
    setLookupIds(updated.map(entry => entry.executorId.trim()))
  }

  const inputs = executorIds.map((executorId, index) => {
    const isLookupCurrent = lookupIds[index] === executorId.trim()
    const lookup = lookups[index]
    const policyLookup = policyLookups[index]
    const registration = registrations[index]
    const policy = registration ? policyLookup.data : undefined
    return {
      id: entries[index].id,
      executorId,
      setExecutorId: (value: string) =>
        updateEntries(
          entries.map((entry, i) =>
            i === index ? { ...entry, executorId: value } : entry,
          ),
        ),
      executor: policy !== undefined ? registration : undefined,
      policy,
      isLoading:
        executorId.trim() !== '' &&
        (!isLookupCurrent || lookup.isLoading || policyLookup.isLoading),
      error: isLookupCurrent ? (lookup.error ?? policyLookup.error) : null,
    }
  })

  return {
    inputs,
    addInput: () =>
      updateEntries([...entries, { id: nextId.current++, executorId: '' }]),
    removeInput: (index: number) =>
      updateEntries(entries.filter((_, i) => i !== index)),
  }
}

/** The state of one executor ID input, as {@link useTaskExecutorInputs} describes each of its inputs. */
export function useTaskExecutorInput(initialExecutorId: string) {
  return useTaskExecutorInputs([initialExecutorId]).inputs[0]
}

/** The input's "<executor> acting as me with <scopes>" phrase, or undefined until its executor's client has a policy. */
export function describeExecutorConsent({
  executor,
  policy,
}: TaskExecutorInput) {
  if (!executor || !policy) {
    return undefined
  }
  const scopes = new Intl.ListFormat('en', { type: 'conjunction' }).format(
    policy.maxScopes ?? [],
  )
  const name = executor.description
    ? `${executor.executorId} (${executor.description})`
    : executor.executorId
  return `${name} acting as me with ${scopes}`
}

export type TaskExecutorFieldProps = {
  label: string
  description: string
  input: TaskExecutorInput
}

/** A required executor ID field with a preview of the registration it names and its scopes. */
export default function TaskExecutorField(props: TaskExecutorFieldProps) {
  const { label, description, input } = props
  const { executorId, setExecutorId, executor, policy, isLoading, error } =
    input

  return (
    <Stack sx={{ gap: 1 }}>
      <TextField
        label={label}
        description={description}
        fullWidth
        required
        value={executorId}
        onChange={e => setExecutorId(e.target.value)}
      />
      {isLoading && <Skeleton variant="rounded" height={64} />}
      {error?.status === 404 && (
        <Alert severity="warning">
          {getTaskExecutorNotFoundMessage(executorId.trim())}
        </Alert>
      )}
      {error && error.status !== 404 && (
        <Alert severity="error">{error.reason}</Alert>
      )}
      {executor && (
        <Alert severity={policy ? 'info' : 'warning'} icon={false}>
          <AlertTitle>{executor.description ?? executor.executorId}</AlertTitle>
          {policy ? (
            <Stack
              direction="row"
              sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}
            >
              {TASK_EXECUTOR_SCOPES_LABEL}
              {policy.maxScopes?.map(scope => (
                <Chip key={scope} size="small" label={scope} />
              ))}
            </Stack>
          ) : (
            TASK_EXECUTOR_NO_EXCHANGE_POLICY_MESSAGE
          )}
        </Alert>
      )}
    </Stack>
  )
}
