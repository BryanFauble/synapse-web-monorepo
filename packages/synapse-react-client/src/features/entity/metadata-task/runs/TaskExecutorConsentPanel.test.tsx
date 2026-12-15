import {
  createMockExternalExecutionTaskBundle,
  createMockTaskExecutorConsent,
  MOCK_CURATION_TASK_ID,
  MOCK_NEXT_TASK_EXECUTOR_ID,
  MOCK_TASK_EXECUTOR_ID,
} from '@/mocks/curation/mockCurationTask'
import { getTaskRunHandlers } from '@/mocks/msw/handlers/curationTaskHandlers'
import { server } from '@/mocks/msw/server'
import { MOCK_USER_ID_2 } from '@/mocks/user/mock_user_profile'
import { createWrapper } from '@/testutils/TestingLibraryUtils'
import { formatOptionalDate } from '@/utils/functions/DateFormatter'
import {
  CurationTask,
  ExternalExecutionTaskProperties,
} from '@sage-bionetworks/synapse-client'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  getConsentExpiresInMessage,
  getDerivedConsentMessage,
  NO_TASK_EXECUTOR_CONSENTS_MESSAGE,
  REVOKE_CONSENT_LABEL,
  REVOKE_CONSENT_WARNING,
} from '../utils/constants'
import TaskExecutorConsentPanel from './TaskExecutorConsentPanel'

const DAY_MS = 24 * 60 * 60 * 1000
const task = createMockExternalExecutionTaskBundle().task!
const consent = createMockTaskExecutorConsent()
const onRevokeConsent = vi.fn()

function renderPanel(panelTask: CurationTask = task) {
  render(
    <TaskExecutorConsentPanel
      taskId={MOCK_CURATION_TASK_ID}
      task={panelTask}
    />,
    { wrapper: createWrapper() },
  )
  return userEvent.setup()
}

beforeEach(() => {
  vi.clearAllMocks()
  server.use(...getTaskRunHandlers({ consents: [consent], onRevokeConsent }))
})

describe('TaskExecutorConsentPanel', () => {
  it('shows each consent with when it was granted and expires, how soon once 30 or fewer days remain, and its source task', async () => {
    const lastingConsent = createMockTaskExecutorConsent({
      expiresOn: new Date(Date.now() + 300 * DAY_MS).toISOString(),
    })
    const expiringConsent = createMockTaskExecutorConsent({
      executorId: MOCK_TASK_EXECUTOR_ID,
      expiresOn: new Date(Date.now() + 10 * DAY_MS).toISOString(),
      sourceTaskId: 77,
    })
    server.use(
      ...getTaskRunHandlers({ consents: [lastingConsent, expiringConsent] }),
    )

    // call under test
    renderPanel()

    await screen.findByText(MOCK_NEXT_TASK_EXECUTOR_ID)
    // The first row is the header.
    const [lasting, expiring] = screen
      .getAllByRole('row')
      .slice(1)
      .map(row => within(row))
    lasting.getByText(formatOptionalDate(lastingConsent.grantedOn))
    lasting.getByText(formatOptionalDate(lastingConsent.expiresOn))
    expect(lasting.queryByText(/^Expires in/)).not.toBeInTheDocument()
    expect(lasting.queryByText(/^Derived from/)).not.toBeInTheDocument()
    expiring.getByText(MOCK_TASK_EXECUTOR_ID)
    expiring.getByText(getConsentExpiresInMessage(10))
    expiring.getByText(getDerivedConsentMessage(77))
  })

  it('offers Revoke to no one but the run-as user', async () => {
    const taskRunAsAnotherUser: CurationTask = {
      ...task,
      taskProperties: {
        ...(task.taskProperties as ExternalExecutionTaskProperties),
        runAsPrincipalId: MOCK_USER_ID_2,
      },
    }

    // call under test
    renderPanel(taskRunAsAnotherUser)

    await screen.findByText(MOCK_NEXT_TASK_EXECUTOR_ID)
    expect(
      screen.queryByRole('button', { name: REVOKE_CONSENT_LABEL }),
    ).not.toBeInTheDocument()
  })

  it("revokes the task's consents once the run-as user confirms that it stops the runs", async () => {
    const user = renderPanel()
    await user.click(
      await screen.findByRole('button', { name: REVOKE_CONSENT_LABEL }),
    )
    const dialog = await screen.findByRole('dialog')
    within(dialog).getByText(REVOKE_CONSENT_WARNING)
    expect(onRevokeConsent).not.toHaveBeenCalled()

    // call under test
    await user.click(
      within(dialog).getByRole('button', { name: REVOKE_CONSENT_LABEL }),
    )

    await waitFor(() =>
      expect(onRevokeConsent).toHaveBeenCalledWith(MOCK_CURATION_TASK_ID),
    )
    await screen.findByText(NO_TASK_EXECUTOR_CONSENTS_MESSAGE)
    expect(
      screen.queryByRole('button', { name: REVOKE_CONSENT_LABEL }),
    ).not.toBeInTheDocument()
  })
})
