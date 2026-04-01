import { Link } from "wouter";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <span className="text-primary-foreground text-sm font-bold">CB</span>
            </div>
            <span className="font-semibold text-foreground">CollabBuy</span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/sign-in" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              Sign in
            </Link>
            <Link
              href="/sign-up"
              className="text-sm bg-primary text-primary-foreground px-4 py-2 rounded-md hover:opacity-90 transition-opacity font-medium"
            >
              Get started
            </Link>
          </div>
        </div>
      </header>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-20 pb-16 text-center">
        <div className="inline-flex items-center gap-2 bg-accent text-accent-foreground px-3 py-1 rounded-full text-sm font-medium mb-6">
          <span className="w-2 h-2 rounded-full bg-primary"></span>
          Split orders, save on delivery fees
        </div>
        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-foreground tracking-tight mb-6">
          Group buying,
          <br />
          <span className="text-primary">made effortless</span>
        </h1>
        <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-10">
          Create group orders on Blinkit, Zomato, and Swiggy. Share a link, pool contributions, and hit the minimum order value together — no more solo delivery fees.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/sign-up"
            className="w-full sm:w-auto bg-primary text-primary-foreground px-8 py-3 rounded-lg font-semibold text-base hover:opacity-90 transition-opacity"
          >
            Start a group order
          </Link>
          <Link
            href="/sign-in"
            className="w-full sm:w-auto border border-border text-foreground px-8 py-3 rounded-lg font-semibold text-base hover:bg-muted transition-colors"
          >
            Sign in
          </Link>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-20">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          {[
            {
              step: "1",
              title: "Create an order",
              desc: "Pick a platform, set the minimum order value, and get a shareable link.",
            },
            {
              step: "2",
              title: "Invite your group",
              desc: "Share the link via WhatsApp, Telegram, or anywhere. Anyone with the link can join.",
            },
            {
              step: "3",
              title: "Contribute and pay",
              desc: "Everyone adds their items and pays their share. Reach the minimum, place the order.",
            },
          ].map((item) => (
            <div key={item.step} className="bg-card border border-card-border rounded-xl p-6">
              <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary font-bold text-lg flex items-center justify-center mb-4">
                {item.step}
              </div>
              <h3 className="font-semibold text-foreground mb-2">{item.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
