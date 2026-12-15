import { useSynapseContext } from '@/utils/context/SynapseContext'
import {
  ListTaskExecutorConsentResponse,
  SynapseClientError,
} from '@sage-bionetworks/synapse-client'
import {
  useMutation,
  UseMutationOptions,
  useQuery,
  useQueryClient,
  UseQueryOptions,
} from '@tanstack/react-query'

/** Lists the executor consents bound to a task. Requires READ on the task's project. */
export function useGetTaskExecutorConsents<
  TData = ListTaskExecutorConsentResponse,
>(
  taskId: number,
  options?: Partial<
    UseQueryOptions<ListTaskExecutorConsentResponse, SynapseClientError, TData>
  >,
) {
  const { synapseClient, keyFactory } = useSynapseContext()
  return useQuery({
    ...options,
    queryKey: keyFactory.getCurationTaskConsentListKey(taskId),
    queryFn: () =>
      synapseClient.curationTaskServicesClient.getRepoV1CurationTaskTaskIdConsent(
        { taskId },
      ),
  })
}

/**
 * Revokes the run-as user's consent to a task's executors: Synapse deletes the task's consents and
 * every consent derived from them, and cancels the active runs of those tasks at once. Only the
 * task's run-as user may revoke it, with their own credentials.
 */
export function useRevokeTaskExecutorConsent(
  options?: Partial<UseMutationOptions<void, SynapseClientError, number>>,
) {
  const { synapseClient, keyFactory } = useSynapseContext()
  const queryClient = useQueryClient()
  return useMutation({
    ...options,
    mutationFn: taskId =>
      synapseClient.curationTaskServicesClient.deleteRepoV1CurationTaskTaskIdConsent(
        { taskId },
      ),
    onSuccess: async (data, taskId, ...rest) => {
      // The task's consents and runs are under its key
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: keyFactory.getCurationTaskIdKey(taskId),
        }),
        queryClient.invalidateQueries({
          queryKey: keyFactory.getTaskRunQueueKey(),
        }),
      ])
      await options?.onSuccess?.(data, taskId, ...rest)
    },
  })
}
