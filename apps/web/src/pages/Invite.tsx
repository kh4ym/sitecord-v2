import { t, tw } from '../lib/lang.ts'
import { ROLE_HINTS, WORK_LABELS, titleOf } from '@sitecord/shared'
import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router'
import { useInvite, useSend } from '../lib/queries.ts'
import { AppNav, Column } from '../Shell.tsx'
import { HAT, showScene } from '../stage/store.ts'
import { Button, LoadError, Skeleton, pill } from '../ui/basics.tsx'
import { LangButton, NavPill, ThemeButton } from '../ui/Nav.tsx'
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
          <LangButton />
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
            <Title>{t(data.role === 'OWNER' ? 'Your house, {house}' : 'Join {house}', { house: data.houseName })}</Title>
            <Card className="mt-7 max-w-md">
              <p className="text-lg">
                {t(data.role === 'OWNER' ? '{name} set this house up for you, in {$city}.' : '{name} invites you as {~role}, in {$city}.', { name: data.invitedBy, role: titleOf(data), city: data.city })}
              </p>
              {data.scopes && <p className="mt-2 font-bold">{t('Does: {$work}', { work: data.scopes.map((w) => WORK_LABELS[w]) })}</p>}
              <p className="mt-2 text-ink-2">{tw(ROLE_HINTS[data.role])}</p>
              <div className="mt-5 flex flex-col gap-2">
                {signedIn ? (
                  <Button busy={send.isPending} onClick={() => send.mutate({ path: `/invites/${encodeURIComponent(token)}/join` }, { onSuccess: () => navigate('/', { replace: true }) })}>
                    {t('Ask to join')}
                  </Button>
                ) : (
                  <>
                    <Link to="/join" state={state} className={pill('primary')}>
                      {t('Create an account')}
                    </Link>
                    <Link to="/signin" state={state} className={pill('plain')}>
                      {t('I already have one')}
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
