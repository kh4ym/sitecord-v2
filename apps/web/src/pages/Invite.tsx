import { ROLE_HINTS, ROLE_LABELS } from '@sitecord/shared'
import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router'
import { useInvite, useSend } from '../lib/queries.ts'
import { AppNav, Column } from '../Shell.tsx'
import { HAT, showScene } from '../stage/store.ts'
import { Button, LoadError, Skeleton, pill } from '../ui/basics.tsx'
import { NavPill, ThemeButton } from '../ui/Nav.tsx'
import { Card, SendProblem, Title } from '../ui/page.tsx'

/** Where an invite link opens, before or after signing in. */
export function Invite({ token, signedIn }: { token: string; signedIn: boolean }) {
  const { data, error, refetch } = useInvite(token)
  const send = useSend()
  const navigate = useNavigate()
  useEffect(() => {
    if (data) showScene('people', { hats: [HAT.OWNER, HAT[data.role]], picked: 1 })
  }, [data])
  const state = { from: `/i/${token}` }
  return (
    <>
      {signedIn ? (
        <AppNav />
      ) : (
        <NavPill>
          <ThemeButton />
        </NavPill>
      )}
      <Column wide>
        {error ? (
          <LoadError error={error} retry={refetch} />
        ) : !data ? (
          <Skeleton className="h-60" />
        ) : (
          <>
            <Title>Join {data.houseName}</Title>
            <Card className="mt-7 max-w-md">
              <p className="text-lg">
                {data.invitedBy} invites you as <strong>{ROLE_LABELS[data.role].toLowerCase()}</strong>, in {data.city}.
              </p>
              <p className="mt-2 text-ink-2">{ROLE_HINTS[data.role].replace('for you to approve', 'for the owner to approve').replace('your budget', 'the budget')}</p>
              <div className="mt-5 flex flex-col gap-2">
                {signedIn ? (
                  <Button busy={send.isPending} onClick={() => send.mutate({ path: `/invites/${encodeURIComponent(token)}/join` }, { onSuccess: () => navigate('/', { replace: true }) })}>
                    Ask to join
                  </Button>
                ) : (
                  <>
                    <Link to="/join" state={state} className={pill('primary')}>
                      Create an account
                    </Link>
                    <Link to="/signin" state={state} className={pill('plain')}>
                      I already have one
                    </Link>
                  </>
                )}
                <SendProblem error={send.error} />
              </div>
            </Card>
          </>
        )}
      </Column>
    </>
  )
}
