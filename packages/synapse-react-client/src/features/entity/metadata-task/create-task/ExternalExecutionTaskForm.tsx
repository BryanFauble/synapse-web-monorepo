import { useGetCurrentUserProfile } from '@/synapse-queries/user/useUserBundle'
import Add from '@mui/icons-material/Add'
import Close from '@mui/icons-material/Close'
import { Alert, Box, Button, IconButton, Stack } from '@mui/material'
import {
  ExternalExecutionTaskProperties,
  ExternalExecutionTaskPropertiesConcreteTypeEnum,
  instanceOfExternalExecutionTaskProperties,
} from '@sage-bionetworks/synapse-client'
import noop from 'lodash-es/noop'
import {
  ADD_DELEGATED_EXECUTOR_LABEL,
  DELEGATED_EXECUTOR_ID_DESCRIPTION,
  DELEGATED_EXECUTOR_ID_LABEL,
  EXTERNAL_EXECUTION_EXECUTOR_ID_DESCRIPTION,
  EXTERNAL_EXECUTION_EXECUTOR_ID_LABEL,
  GENERIC_SAVE_ERROR_MESSAGE,
  getExternalExecutionConsentLabel,
  MAX_DELEGATED_EXECUTORS,
  REMOVE_DELEGATED_EXECUTOR_LABEL,
} from '../utils/constants'
import CommonTaskFields from './CommonTaskFields'
import { ComputeTaskFormProps } from './ComputeTaskForm'
import ProjectSelectorField from './ProjectSelectorField'
import RunAsConsentField, { useRunAsConsent } from './RunAsConsentField'
import TaskExecutorField, {
  describeExecutorConsent,
  useTaskExecutorInputs,
} from './TaskExecutorField'
import TaskFormActions from './TaskFormActions'
import TaskFormHeader from './TaskFormHeader'
import { useCurationTaskFormState } from './useCurationTaskFormState'

export type ExternalExecutionTaskFormProps = ComputeTaskFormProps

function isDefined<T>(value: T | undefined): value is T {
  return value !== undefined
}

/**
 * The create/edit form for an External Execution task (`ExternalExecutionTaskProperties`): the
 * executor that runs it, and the delegated executors whose tasks its runs may save. The executors act
 * as the current user, who must consent to that on every save. Properties the form doesn't show,
 * such as the task's input run and heartbeat, are kept as they are.
 */
export default function ExternalExecutionTaskForm(
  props: ExternalExecutionTaskFormProps,
) {
  const {
    projectId,
    task,
    onCreated,
    onSaved,
    onDeleted,
    onBack,
    onCancel,
    onExit,
    pageTitle,
    pageDescription,
  } = props

  const form = useCurationTaskFormState({ projectId, task, onDeleted })
  const { isEditMode } = form
  const initialProperties =
    task?.taskProperties &&
    instanceOfExternalExecutionTaskProperties(task.taskProperties)
      ? task.taskProperties
      : undefined
  // The first input is the task's executor; the rest are its delegated executors.
  const executors = useTaskExecutorInputs([
    initialProperties?.executorId ?? '',
    ...(initialProperties?.delegatedExecutorIds ?? []),
  ])
  const [executorInput, ...delegatedExecutorInputs] = executors.inputs
  const executorConsent = describeExecutorConsent(executorInput)
  const delegatedExecutorConsents = delegatedExecutorInputs
    .map(describeExecutorConsent)
    .filter(isDefined)
  // Consent can only be given once every executor the task names is registered and its client has a policy.
  const consent = useRunAsConsent(
    executorConsent &&
      delegatedExecutorConsents.length === delegatedExecutorInputs.length
      ? getExternalExecutionConsentLabel(
          executorConsent,
          delegatedExecutorConsents,
        )
      : undefined,
  )
  const { data: currentUserProfile } = useGetCurrentUserProfile()
  const runAsPrincipalId = currentUserProfile?.ownerId

  const isValid =
    form.isCommonFieldsValid &&
    form.isProjectValid &&
    consent.hasConsented &&
    runAsPrincipalId != null

  async function handleSubmit() {
    const taskProperties: ExternalExecutionTaskProperties = {
      ...initialProperties,
      concreteType:
        ExternalExecutionTaskPropertiesConcreteTypeEnum.org_sagebionetworks_repo_model_curation_execution_ExternalExecutionTaskProperties,
      executorId: executorInput.executorId.trim(),
      delegatedExecutorIds: delegatedExecutorInputs.map(input =>
        input.executorId.trim(),
      ),
      runAsPrincipalId: Number(runAsPrincipalId),
    }
    const result = await form.submitTaskAndStatus({
      ...(isEditMode ? task : undefined),
      projectId: form.effectiveProjectId,
      dataType: form.dataType.trim() || undefined,
      instructions: form.instructions.trim() || undefined,
      // An empty assignee is no assignee
      assigneePrincipalId: (form.assigneePrincipalId ?? '') || undefined,
      taskProperties,
    })
    if (isEditMode) {
      onSaved?.(result)
    } else {
      onCreated?.(result)
    }
  }

  return (
    <Stack sx={{ gap: 3 }}>
      <TaskFormHeader
        onExit={onExit}
        pageTitle={pageTitle}
        pageDescription={pageDescription}
      />

      <Stack sx={{ gap: 3, width: '100%', maxWidth: 700, mx: 'auto' }}>
        {form.showProjectSelector && (
          <ProjectSelectorField
            value={form.selectedProjectId}
            onChange={form.setSelectedProjectId}
          />
        )}

        <CommonTaskFields
          dataType={form.dataType}
          onDataTypeChange={form.setDataType}
          dueDate={form.displayedDueDate}
          onDueDateChange={form.setPendingDueDate}
          instructions={form.instructions}
          onInstructionsChange={form.setInstructions}
          assigneePrincipalId={form.assigneePrincipalId}
          onAssigneePrincipalIdChange={form.setAssigneePrincipalId}
        />

        <Stack sx={{ gap: 2 }}>
          <TaskExecutorField
            label={EXTERNAL_EXECUTION_EXECUTOR_ID_LABEL}
            description={EXTERNAL_EXECUTION_EXECUTOR_ID_DESCRIPTION}
            input={executorInput}
          />
          {delegatedExecutorInputs.map((input, index) => (
            <Stack
              key={input.id}
              direction="row"
              sx={{ gap: 1, alignItems: 'flex-start' }}
            >
              <Box sx={{ flex: 1 }}>
                <TaskExecutorField
                  label={DELEGATED_EXECUTOR_ID_LABEL}
                  description={DELEGATED_EXECUTOR_ID_DESCRIPTION}
                  input={input}
                />
              </Box>
              <IconButton
                aria-label={REMOVE_DELEGATED_EXECUTOR_LABEL}
                onClick={() => executors.removeInput(index + 1)}
              >
                <Close />
              </IconButton>
            </Stack>
          ))}
          {delegatedExecutorInputs.length < MAX_DELEGATED_EXECUTORS && (
            <Button
              variant="outlined"
              startIcon={<Add />}
              onClick={executors.addInput}
              sx={{ alignSelf: 'flex-start' }}
            >
              {ADD_DELEGATED_EXECUTOR_LABEL}
            </Button>
          )}
        </Stack>

        <RunAsConsentField
          consent={consent}
          runAsPrincipalId={runAsPrincipalId}
          initialRunAsPrincipalId={initialProperties?.runAsPrincipalId}
        />

        {form.error && (
          <Alert severity="error">
            {form.error.reason ?? GENERIC_SAVE_ERROR_MESSAGE}
          </Alert>
        )}
      </Stack>

      <TaskFormActions
        isEditMode={isEditMode}
        isPending={form.isPending}
        isValid={isValid}
        onSubmit={() => void handleSubmit().catch(noop)}
        onBack={onBack}
        onCancel={onCancel}
        canDelete={form.canDelete}
        showDeleteConfirmation={form.showDeleteConfirmation}
        onRequestDelete={() => form.setShowDeleteConfirmation(true)}
        onConfirmDelete={() => {
          if (task?.taskId != null) form.deleteTask(task.taskId)
        }}
        onCancelDelete={() => form.setShowDeleteConfirmation(false)}
        isDeletePending={form.isDeletePending}
      />
    </Stack>
  )
}
