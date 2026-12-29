/** Renate and Jupp, drawn like the court cards: flat colors, small eyes, a lot of hair or a cap. */
import { PEOPLE, type Regular } from './people.ts'

export type Mood = 'calm' | 'talk' | 'glad' | 'sour'

const INK = '#17130f'
const SKIN = '#f3c9a4'
const RUDDY = '#f0b991'

function Mouth({ mood, y, color, dry }: { mood: Mood; y: number; color: string; dry?: boolean }) {
  if (mood === 'talk')
    return (
      <path
        d={`M-3.800 ${y - 1.2}C-2 ${y - 2} 2 ${y - 2} 3.800 ${y - 1.2} 3 ${y + 3} -3 ${y + 3}-3.800 ${y - 1.2}z`}
        fill="#6d1f16"
      />
    )
  if (mood === 'glad')
    return (
      <path
        d={`M-5 ${y - 1.6}C-2 ${y - 0.6} 2 ${y - 0.6} 5 ${y - 1.6} 3.600 ${y + 3} -3.600 ${y + 3}-5 ${y - 1.6}z`}
        fill="#6d1f16"
      />
    )
  const bend = mood === 'sour' ? -2.2 : dry ? 0.3 : 1.6
  return (
    <path
      d={`M-4 ${y}C-1.500 ${y + bend} 1.500 ${y + bend} 4 ${y - (dry && mood === 'calm' ? 0.9 : 0)}`}
      stroke={color}
      stroke-width="1.700"
      stroke-linecap="round"
      fill="none"
    />
  )
}

const Eyes = ({ x, y, mood }: { x: number; y: number; mood: Mood }) =>
  mood === 'glad' ? (
    <path
      d={`M${-x - 2} ${y + 0.6}C${-x - 1} ${y - 1.6} ${-x + 1} ${y - 1.6} ${-x + 2} ${y + 0.6}M${x - 2} ${y + 0.6}C${x - 1} ${y - 1.6} ${x + 1} ${y - 1.6} ${x + 2} ${y + 0.6}`}
      stroke={INK}
      stroke-width="1.500"
      stroke-linecap="round"
      fill="none"
    />
  ) : (
    <g fill={INK}>
      <circle cx={-x} cy={y} r="1.700" />
      <circle cx={x} cy={y} r="1.700" />
    </g>
  )

function Renate({ mood }: { mood: Mood }) {
  const hair = '#cfcac0'
  const shade = '#aaa396'
  const coat = '#1c4f9c'
  return (
    <g>
      {/* bob, back */}
      <path
        d="M-19 0C-23-32-13-42 1-42S23-32 19 0C16 4 10 4 8 2H-8C-10 4-16 4-19 0z"
        fill={shade}
      />
      <path d="M-42 50C-40 21-23 12-9 9L0 14 9 9C23 12 40 21 42 50z" fill={coat} />
      <path d="M0 14 9 9C23 12 40 21 42 50H0z" fill="#000" opacity=".16" />
      {/* blouse */}
      <path d="M-9 9 0 26 9 9 6 6H-6z" fill="#fffdf8" />
      <path d="M-7-4H7V9L0 16-7 9z" fill={SKIN} />
      <path d="M-7 1C-3 5 3 5 7 1V5C3 8-3 8-7 5z" fill="#000" opacity=".14" />
      <path d="M-13-24C-13-35 13-35 13-24V-12C13-3 6 3 0 3S-13-3-13-12z" fill={SKIN} />
      <Eyes x={5.2} y={-12.5} mood={mood} />
      {/* glasses */}
      <g fill="none" stroke={INK} stroke-width="1.300">
        <circle cx="-5.300" cy="-12.700" r="4.500" />
        <circle cx="5.300" cy="-12.700" r="4.500" />
        <path d="M-.9-13.300C-.4-14 .4-14 .9-13.300M-9.800-13.500-13-15M9.800-13.500 13-15" />
      </g>
      <path
        d={
          mood === 'sour'
            ? 'M-9-19.600-3-18M9-19.600 3-18'
            : 'M-9-18.600C-7-20.200-4.500-20.200-3-19.300M9-19.600C7-21.200 4.500-21.200 3-20.300'
        }
        stroke={shade}
        stroke-width="1.500"
        stroke-linecap="round"
        fill="none"
      />
      <Mouth mood={mood} y={-3.4} color="#a3402f" dry />
      {/* the pencil behind the ear: Renate keeps the score */}
      <g transform="rotate(-30 15 -17)">
        <rect x="12" y="-19" width="17" height="3.600" fill="#f2b632" />
        <rect x="27.500" y="-19" width="3.400" height="3.600" fill="#c8102e" />
      </g>
      {/* bob, front: a side parting */}
      <path
        d="M-16-6C-21-30-12-39 3-39 17-39 20-28 16-6 14-14 13-21 10-27 3-23-6-23-12-26-14-20-14-12-16-6z"
        fill={hair}
      />
      <circle cx="-15" cy="-2" r="1.900" fill="#f2b632" />
      <circle cx="15" cy="-2" r="1.900" fill="#f2b632" />
    </g>
  )
}

function Jupp({ mood }: { mood: Mood }) {
  const hair = '#b5652a'
  const cap = '#5d6a63'
  return (
    <g>
      <path d="M-44 50C-42 20-25 11-10 8L0 14 10 8C25 11 42 20 44 50z" fill="#d99a2b" />
      <path d="M0 14 10 8C25 11 42 20 44 50H0z" fill="#000" opacity=".12" />
      {/* braces */}
      <path d="M-22 13-17 50M22 13 17 50" stroke={INK} stroke-width="4.500" />
      <path d="M-9 9-1 22 0 14 1 22 9 9 0 13z" fill="#b87d1c" />
      <path d="M-8-4H8V9L0 15-8 9z" fill={RUDDY} />
      <path d="M-8 1C-3 6 3 6 8 1V5C3 9-3 9-8 5z" fill="#000" opacity=".14" />
      {/* side hair and ears */}
      <path
        d="M-17-24-15.500-8M17-24 15.500-8"
        stroke={hair}
        stroke-width="4"
        stroke-linecap="round"
      />
      <circle cx="-16" cy="-11" r="3" fill={RUDDY} />
      <circle cx="16" cy="-11" r="3" fill={RUDDY} />
      <path
        d="M-15.500-24C-15.500-35 15.500-35 15.500-24V-10C15.500 0 7 4.500 0 4.500S-15.500 0-15.500-10z"
        fill={RUDDY}
      />
      <circle cx="-9.500" cy="-6.500" r="3.300" fill="#e58a6a" opacity=".55" />
      <circle cx="9.500" cy="-6.500" r="3.300" fill="#e58a6a" opacity=".55" />
      <Eyes x={5.4} y={-14} mood={mood} />
      <path
        d={
          mood === 'sour'
            ? 'M-9.500-19.800-3.500-17.400M9.500-19.800 3.500-17.400'
            : 'M-9.500-18.400C-7.500-20.600-5-20.400-3.200-19M9.500-18.400C7.500-20.600 5-20.400 3.200-19'
        }
        stroke={hair}
        stroke-width="2.200"
        stroke-linecap="round"
        fill="none"
      />
      <path
        d="M-2.800-8.500C-2.800-12 2.800-12 2.800-8.500 2.800-6.300-2.800-6.300-2.800-8.500z"
        fill="#e58a6a"
      />
      <Mouth mood={mood} y={-0.6} color="#8c3324" />
      {/* mustache */}
      <path
        d="M0-6.500C3-8.500 9-7.500 12.500-2.500 9-2.600 4-1.600 0-4 -4-1.600-9-2.600-12.500-2.500-9-7.500-3-8.500 0-6.500z"
        fill={hair}
      />
      {/* flat cap */}
      <path d="M-20-25C-24-36-10-42 4-41 19-40 25-32 19-24 8-28-8-29-20-25z" fill={cap} />
      <path d="M-23-22C-22-28-9-31 2-30 13-29 20-26.500 20-23 9-27-8-27-23-22z" fill="#3f4a44" />
      <circle cx="5" cy="-41" r="1.700" fill="#3f4a44" />
    </g>
  )
}

export function Bust({
  seat,
  mood = 'calm',
  label = true,
}: {
  seat: Regular
  mood?: Mood
  label?: boolean
}) {
  return (
    <svg
      class="pl-bust"
      viewBox="-34 -48 68 68"
      role={label ? 'img' : 'presentation'}
      aria-label={label ? PEOPLE[seat].name : undefined}
      aria-hidden={!label}
    >
      {seat === 1 ? <Renate mood={mood} /> : <Jupp mood={mood} />}
    </svg>
  )
}
