import {
  CurationTaskProperties,
  instanceOfUploadTaskProperties,
} from '@sage-bionetworks/synapse-client'
import { useState } from 'react'
import { getRunAsConsentLabel } from '../utils/constants'
import { useRunAsConsent } from './RunAsConsentField'
import {
  describeExecutorConsent,
  useTaskExecutorInput,
} from './TaskExecutorField'
import {
  getUploadTypeFields,
  isUploadTypeFieldsValid,
  UploadTypeFields,
} from './utils/buildUploadTaskPayload'

type EditableUploadTypeFields = Omit<
  UploadTypeFields,
  'executorId' | 'nextTaskExecutorId'
>

/**
 * Owns the Upload Task-specific fields of `UploadTaskForm`: their values, the registrations their
 * executor IDs name, and the user's consent to those executors acting as them. Any change to the
 * executors, their scopes or the next task changes the consent text, and so withdraws the consent.
 */
export function useUploadTypeFields(
  taskProperties: CurationTaskProperties | undefined,
) {
  const initialProperties =
    taskProperties && instanceOfUploadTaskProperties(taskProperties)
      ? taskProperties
      : undefined
  const [editableFields, setEditableFields] =
    useState<EditableUploadTypeFields>(() =>
      getUploadTypeFields(initialProperties),
    )
  const executorInput = useTaskExecutorInput(
    initialProperties?.executorId ?? '',
  )
  const nextTaskExecutorInput = useTaskExecutorInput(
    initialProperties?.nextTaskTemplate?.executorId ?? '',
  )

  const fields: UploadTypeFields = {
    ...editableFields,
    executorId: executorInput.executorId,
    nextTaskExecutorId: nextTaskExecutorInput.executorId,
  }
  const executorConsent = describeExecutorConsent(executorInput)
  const nextTaskExecutorConsent = fields.hasNextTask
    ? describeExecutorConsent(nextTaskExecutorInput)
    : undefined
  // Consent can only be given once every executor the task names is registered and its client has a policy.
  const consentLabel =
    executorConsent && (!fields.hasNextTask || nextTaskExecutorConsent)
      ? getRunAsConsentLabel(executorConsent, nextTaskExecutorConsent)
      : undefined
  const consent = useRunAsConsent(consentLabel)

  function updateFields(update: Partial<EditableUploadTypeFields>) {
    setEditableFields(current => ({ ...current, ...update }))
  }

  return {
    fields,
    updateFields,
    executorInput,
    nextTaskExecutorInput,
    consent,
    /** The run-as user the task had when it was opened, if any. */
    initialRunAsPrincipalId: initialProperties?.runAsPrincipalId,
    isValid: isUploadTypeFieldsValid(fields) && consent.hasConsented,
  }
}
