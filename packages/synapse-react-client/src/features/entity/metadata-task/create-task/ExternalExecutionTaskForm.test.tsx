import {
  createMockExternalExecutionTaskBundle,
  createMockNextTaskExecutorExchangePolicy,
  createMockOAuthClientTokenExchangePolicy,
  MOCK_NEXT_TASK_EXECUTOR_ID,
  MOCK_TASK_EXECUTOR_ID,
} from '@/mocks/curation/mockCurationTask'
import {
  getCurationTaskHandlers,
  getOAuthClientExchangePolicyHandlers,
  getTaskExecutorHandlers,
} from '@/mocks/msw/handlers/curationTaskHandlers'
import { getEntityPermissionsHandler } from '@/mocks/msw/handlers/entityHandlers'
import { server } from '@/mocks/msw/server'
import { MOCK_USER_ID, MOCK_USER_ID_2 } from '@/mocks/user/mock_user_profile'
import { createWrapper } from '@/testutils/TestingLibraryUtils'
import { BackendDestinationEnum, getEndpoint } from '@/utils/functions'
import {
  CurationTask,
  ExternalExecutionTaskProperties,
} from '@sage-bionetworks/synapse-client'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  ADD_DELEGATED_EXECUTOR_LABEL,
  DELEGATED_EXECUTOR_ID_LABEL,
  getTaskExecutorNotFoundMessage,
  RUN_AS_REPLACED_WARNING,
} from '../utils/constants'
import ExternalExecutionTaskForm from './ExternalExecutionTaskForm'

vi.mock('@/components/UserSearchBox/UserSearchBox', () => ({
  default: () => <div data-testid="mock-user-search-box" />,
}))

const REPO_ORIGIN = getEndpoint(BackendDestinationEnum.REPO_ENDPOINT)
const task = createMockExternalExecutionTaskBundle().task!
const taskProperties = task.taskProperties as ExternalExecutionTaskProperties

const onUpdate = vi.fn<(task: CurationTask) => void>()

beforeEach(() => {
  vi.clearAllMocks()
  server.use(
    ...getCurationTaskHandlers({
      bundle: createMockExternalExecutionTaskBundle(),
      onUpdate,
    }),
    ...getTaskExecutorHandlers(),
    ...getOAuthClientExchangePolicyHandlers({
      policies: [
        createMockOAuthClientTokenExchangePolicy(),
        createMockNextTaskExecutorExchangePolicy(),
      ],
    }),
    getEntityPermissionsHandler(REPO_ORIGIN, { canEdit: true }),
  )
})

function renderForm(formTask: CurationTask, onSaved = vi.fn()) {
  render(<ExternalExecutionTaskForm task={formTask} onSaved={onSaved} />, {
    wrapper: createWrapper(),
  })
  return userEvent.setup()
}

function getConsentCheckbox() {
  return screen.getByRole('checkbox', { name: /i consent to/i })
}

describe('ExternalExecutionTaskForm', () => {
  it('refuses to save until the user consents, and while a delegated executor is not registered', async () => {
    const user = renderForm(task)
    await screen.findByText('RAPID Sample Sheet')
    const saveButton = screen.getByRole('button', { name: /^save$/i })
    expect(saveButton).toBeDisabled()
    await user.click(getConsentCheckbox())
    expect(saveButton).toBeEnabled()

    // call under test
    await user.click(
      screen.getByRole('button', { name: ADD_DELEGATED_EXECUTOR_LABEL }),
    )
    await user.type(
      screen.getByRole('textbox', {
        name: new RegExp(`^${DELEGATED_EXECUTOR_ID_LABEL}`),
      }),
      'unknown',
    )

    expect(
      await screen.findByText(getTaskExecutorNotFoundMessage('unknown')),
    ).toBeInTheDocument()
    expect(getConsentCheckbox()).not.toBeChecked()
    expect(getConsentCheckbox()).toBeDisabled()
    expect(saveButton).toBeDisabled()
  })

  it('saves the task run as the current user, with its delegated executors, once they consent to every executor', async () => {
    const taskRunAsAnotherUser: CurationTask = {
      ...task,
      taskProperties: { ...taskProperties, runAsPrincipalId: MOCK_USER_ID_2 },
    }
    const onSaved = vi.fn()
    const user = renderForm(taskRunAsAnotherUser, onSaved)
    expect(await screen.findByText(RUN_AS_REPLACED_WARNING)).toBeInTheDocument()
    await screen.findByText('RAPID Sample Sheet')
    await user.click(
      screen.getByRole('button', { name: ADD_DELEGATED_EXECUTOR_LABEL }),
    )
    await user.type(
      screen.getByRole('textbox', {
        name: new RegExp(`^${DELEGATED_EXECUTOR_ID_LABEL}`),
      }),
      MOCK_TASK_EXECUTOR_ID,
    )
    await screen.findByText('RAPID Intake')
    expect(getConsentCheckbox()).toHaveAccessibleName(
      "I consent to rapid-samplesheet (RAPID Sample Sheet) acting as me with view and download for this task's runs, and to rapid-intake (RAPID Intake) acting as me with view, download, and modify for the runs of the tasks it creates. My consent lasts 365 days, and each save of this task renews it.",
    )
    await user.click(getConsentCheckbox())

    // call under test
    await user.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    expect(onUpdate.mock.calls[0][0]).toEqual({
      ...taskRunAsAnotherUser,
      taskProperties: {
        ...taskProperties,
        executorId: MOCK_NEXT_TASK_EXECUTOR_ID,
        delegatedExecutorIds: [MOCK_TASK_EXECUTOR_ID],
        runAsPrincipalId: MOCK_USER_ID,
      },
    })
  })
})
