import { LandingMountain } from "@/components/story/LandingMountain";
import { LoginForm } from "@/components/story/LoginForm";
import { YEAR } from "@/lib/types";

const OPT_OUT_URL = process.env.NEXT_PUBLIC_OPT_OUT_URL;

export default function Home() {
  return (
    <main className="landing">
      <LandingMountain />
      <p className="wordmark">Commit Climb</p>
      <div className="landing-box">
        <h1>Your {YEAR} on GitHub, but fun</h1>
        <p className="lead">Your top repo, your stars, your streak, and a title you can brag about.</p>
        <LoginForm />
      </div>
      {OPT_OUT_URL && (
        <p className="opt-out">
          Rather not be shown? <a href={OPT_OUT_URL}>Opt out on GitHub</a>
        </p>
      )}
    </main>
  );
}
