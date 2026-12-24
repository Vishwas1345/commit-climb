import Link from "next/link";
import { isGithubLink, type Card } from "./model";
import { RepoQuiz } from "./RepoQuiz";

const MOST_STARS = 24;
const CONFETTI = 36;

type Props = {
  card: Card;
  avatarUrl: string;
  next: string;
  first: boolean;
  /** Asks before it shows the top repo. */
  quiz: boolean;
  /** Told once the guess is made. */
  onSolve?: () => void;
};

/** One paper card: a small label, one big answer, one line and a picture of the numbers. */
export function CardFace({ card, avatarUrl, next, first, quiz, onSolve }: Props) {
  const { id, kicker, big, unit, line, stickers, fact } = card;
  const isNumber = /^[\d,]+\+?$/.test(big);
  const buddy = id === "bestie" ? String(fact.values.buddy) : null;
  const face = (
    <>
      {id === "title" && <Badge avatarUrl={avatarUrl} />}
      {/* eslint-disable-next-line @next/next/no-img-element -- a small picture GitHub already serves at this size */}
      {buddy && <img className="buddy" src={String(fact.values.avatarUrl)} alt="" width={88} height={88} />}
      <h2 id={`${id}-title`} tabIndex={-1}>
        <span className="kicker">{kicker} </span>
        {isNumber ? (
          <>
            <span className="sr-only">{big} </span>
            <span className="big number" aria-hidden="true" data-count={big.replace(/\D/g, "")}>
              {big}
            </span>
          </>
        ) : (
          <span className="big" data-letters={id === "title" ? "" : undefined} data-long={big.length > 16 ? "" : undefined}>
            {big}
          </span>
        )}
        {unit && <span className="unit"> {unit}</span>}
      </h2>
      {id === "stars" && <Stars count={Math.min(MOST_STARS, Number(fact.values.total))} />}
      <p className="line">{line}</p>
      {fact.bars && id === "clock" && <Clock bars={fact.bars} peak={Number(fact.values.at)} />}
      {fact.bars && id !== "clock" && fact.bars.length > 1 && <Bars bars={fact.bars} />}
      {!!stickers?.length && (
        <ul className="stickers">
          {stickers.map(({ text, url }) => (
            <li key={text} className="sticker">
              {url && isGithubLink(url) ? (
                <a href={url} target="_blank" rel="noopener noreferrer">
                  {text}
                  <span className="sr-only"> (opens GitHub in a new tab)</span>
                </a>
              ) : (
                text
              )}
            </li>
          ))}
        </ul>
      )}
      {(id === "merge" || id === "lines") && (
        <p className="small">
          From {Number(fact.values.pulls)} public pull {fact.values.pulls === 1 ? "request" : "requests"} we checked.
        </p>
      )}
      {id === "mix" && <p className="small">Public work only.</p>}
      {id === "hello" && <p className="small">Every hill behind this card is a week. Tall hill, busy week.</p>}
      {buddy && (
        <p className="buddy-link">
          <Link href={`/${buddy}`}>See {buddy}’s year</Link>
        </p>
      )}
    </>
  );
  return (
    <div className="card-wrap" data-card={id}>
      {id === "title" && (
        <div className="confetti" aria-hidden="true">
          {Array.from({ length: CONFETTI }, (_, i) => (
            <i key={i} />
          ))}
        </div>
      )}
      <div className="card">
        {quiz && id === "repo" && fact.bars && fact.bars.length > 1 ? (
          <RepoQuiz onSolve={onSolve} answer={fact.bars[0].name} names={fact.bars.map((bar) => bar.name)} titleId={`${id}-title`}>
            {face}
          </RepoQuiz>
        ) : (
          face
        )}
        <p className="card-foot">
          <a href={fact.proofUrl} target="_blank" rel="noopener noreferrer" title={fact.label}>
            See it on GitHub<span className="sr-only">: {fact.label} (opens a new tab)</span>
          </a>
          <a href={`#${next}`} className="next">
            {first ? "Let’s go" : next === "poster" ? "Get my poster" : "Next"} <span aria-hidden="true">↓</span>
          </a>
        </p>
      </div>
    </div>
  );
}

/** A day from midnight to midnight, one bar per hour. */
function Clock({ bars, peak }: { bars: { name: string; value: number }[]; peak: number }) {
  const most = Math.max(...bars.map((bar) => bar.value));
  return (
    <div className="clock" role="img" aria-label={`Commits by hour of the day. Most at ${bars[peak].name}.`}>
      <div className="clock-bars">
        {bars.map(({ name, value }, hour) => (
          <i key={name} data-peak={hour === peak ? "" : undefined} style={{ height: `${Math.max(4, (value / most) * 100)}%` }} />
        ))}
      </div>
      <p>
        <span>midnight</span>
        <span>noon</span>
        <span>midnight</span>
      </p>
    </div>
  );
}

function Bars({ bars }: { bars: { name: string; value: number }[] }) {
  const most = Math.max(...bars.map((bar) => bar.value));
  return (
    <ul className="bars">
      {bars.map(({ name, value }) => (
        <li key={name} className="bar">
          <span>{name}</span> <b>{value.toLocaleString("en-US")}</b>
          <i style={{ width: `${Math.max(3, (value / most) * 100)}%` }} />
        </li>
      ))}
    </ul>
  );
}

function Stars({ count }: { count: number }) {
  return (
    <div className="stars" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <svg key={i} className="star" viewBox="0 0 24 24">
          <path d="M12 1.8l3.1 6.5 7.1.9-5.2 4.9 1.3 7.1L12 17.7l-6.3 3.5L7 14.1 1.8 9.2l7.1-.9z" />
        </svg>
      ))}
    </div>
  );
}

/** A prize rosette with the person's own picture in the middle. */
function Badge({ avatarUrl }: { avatarUrl: string }) {
  return (
    <div className="badge" aria-hidden="true">
      <svg viewBox="0 0 120 150">
        <path d="M38 92l-14 52 20-9 13 14 10-45zM82 92l14 52-20-9-13 14-10-45z" fill="#e4573d" />
        {Array.from({ length: 12 }, (_, i) => (
          <circle key={i} cx="60" cy="16" r="15" fill={i % 2 ? "#ffc24b" : "#fff3d6"} transform={`rotate(${i * 30} 60 60)`} />
        ))}
        <circle cx="60" cy="60" r="44" fill="#fff" />
      </svg>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small picture GitHub already serves at this size */}
      <img src={avatarUrl} alt="" width={80} height={80} />
    </div>
  );
}
