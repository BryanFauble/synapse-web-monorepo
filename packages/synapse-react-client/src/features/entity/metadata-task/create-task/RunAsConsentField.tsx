import FieldDescription from '@/components/FieldDescription'
import { UserBadge } from '@/components/UserCard/UserBadge'
import {
  Alert,
  Checkbox,
  FormControlLabel,
  Stack,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import {
  RUN_AS_CONSENT_UNAVAILABLE_LABEL,
  RUN_AS_DESCRIPTION,
  RUN_AS_LABEL,
  RUN_AS_REPLACED_WARNING,
} from '../utils/constants'

/**
 * The user's consent to a task's executors acting as them. The consent covers `consentLabel` as it
 * reads when it is given, so any change to that text withdraws it.
 */
export function useRunAsConsent(consentLabel: string | undefined) {
  const [consentedTo, setConsentedTo] = useState<string>()
  return {
    /** The text the user consents to, or undefined while an executor the task names is not registered or its client has no policy. */
    consentLabel,
    hasConsented: consentLabel != null && consentedTo === consentLabel,
    setHasConsented: (consented: boolean) =>
      setConsentedTo(consented ? consentLabel : undefined),
  }
}

export type RunAsConsentFieldProps = {
  consent: ReturnType<typeof useRunAsConsent>
  /** The current user, who becomes the task's run-as user by saving it. */
  runAsPrincipalId: string | undefined
  /** The run-as user the task had when it was opened, if any. */
  initialRunAsPrincipalId: number | undefined
}

/** The user an executor task runs as, and the checkbox by which they consent to its executors acting as them. */
export default function RunAsConsentField(props: RunAsConsentFieldProps) {
  const { consent, runAsPrincipalId, initialRunAsPrincipalId } = props
  return (
    <Stack sx={{ gap: 1 }}>
      <Typography variant="label" component="p">
        {RUN_AS_LABEL}
      </Typography>
      <FieldDescription>{RUN_AS_DESCRIPTION}</FieldDescription>
      <UserBadge userId={runAsPrincipalId} disableLink />
      {initialRunAsPrincipalId != null &&
        runAsPrincipalId != null &&
        initialRunAsPrincipalId.toString() !== runAsPrincipalId && (
          <Alert severity="warning">{RUN_AS_REPLACED_WARNING}</Alert>
        )}
      <FormControlLabel
        control={
          <Checkbox
            required
            checked={consent.hasConsented}
            disabled={consent.consentLabel == null}
            onChange={e => consent.setHasConsented(e.target.checked)}
          />
        }
        label={consent.consentLabel ?? RUN_AS_CONSENT_UNAVAILABLE_LABEL}
      />
    </Stack>
  )
}
