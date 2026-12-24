import { useState, type FormEvent } from "react";
import { ArrowUpRight, BookOpen, LoaderCircle, Microscope, Search, Sparkles } from "lucide-react";
import MarkdownMessage from "./MarkdownMessage";

type Article = { title: string; url: string; source?: string | null; publishedAt?: string | null; language?: string | null };
const API_URL = import.meta.env.VITE_NEXUS_API_URL || "";

export default function ResearchPanel() {
  const [query, setQuery] = useState("");
  const [articles, setArticles] = useState<Article[]>([]);
  const [searchedFor, setSearchedFor] = useState("");
  const [provider, setProvider] = useState("");
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [error, setError] = useState("");
  const [summaryError, setSummaryError] = useState("");

  async function searchSources(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    if (!value || busy) return;
    setBusy(true);
    setError("");
    setSummary("");
    setSummaryError("");
    setArticles([]);
    try {
      const response = await fetch(API_URL + "/api/news?q=" + encodeURIComponent(value), { signal: AbortSignal.timeout(25000) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message || data.error || "Research sources are unavailable.");
      const safeArticles = Array.isArray(data.articles) ? data.articles.filter((article: Article) => {
        try { const url = new URL(article.url); return url.protocol === "https:" || url.protocol === "http:"; }
        catch { return false; }
      }) : [];
      setArticles(safeArticles);
      setProvider(typeof data.source === "string" ? data.source : "News sources");
      setSearchedFor(value);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not search research sources.");
    } finally {
      setBusy(false);
    }
  }

  async function createSummary() {
    if (!articles.length || summarizing) return;
    setSummarizing(true);
    setSummaryError("");
    try {
      const sourceList = articles.map((article, index) => `${index + 1}. ${article.title} | ${article.source || "Source"} | ${article.publishedAt || "Date unavailable"} | ${article.url}`).join("\n");
      const response = await fetch(API_URL + "/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: `Prepare a concise research brief about "${searchedFor}" using ONLY the source records below. Separate verified points from uncertainty, do not add facts absent from the source records, and include the exact source URLs next to the points they support. If the records do not contain enough information, say so.\n\nSOURCE RECORDS:\n${sourceList}` }]
        }),
        signal: AbortSignal.timeout(65000)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.reply !== "string" || !data.reply.trim()) throw new Error(data.error?.message || "The research brief could not be generated.");
      setSummary(data.reply);
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : "Could not generate the research brief.");
    } finally {
      setSummarizing(false);
    }
  }

  return <div className="feature-page research-page">
    <div className="feature-heading">
      <div className="code-kicker">NEXUS RESEARCH</div>
      <h1>Explore with sources.</h1>
      <p>Search recent reporting, inspect original sources, and create a brief grounded in the returned records.</p>
    </div>
    <form className="research-search" onSubmit={searchSources}>
      <Search size={18}/>
      <input value={query} onChange={event => setQuery(event.target.value)} maxLength={120} placeholder="Search a topic, technology or current event…" aria-label="Research topic"/>
      <button type="submit" disabled={!query.trim() || busy}>{busy ? <LoaderCircle size={16} className="spin"/> : <Search size={16}/>} {busy ? "Searching…" : "Search"}</button>
    </form>
    <p className="research-disclosure">Search uses GDELT recent-news records, with Google News RSS as a fallback if GDELT times out (up to 8 articles). It is not a full web crawler or academic-paper database.</p>
    {error && <div className="apierror"><b>Search failed</b><p>{error}</p></div>}
    {searchedFor && !busy && <div className="research-results-heading"><b>Sources for “{searchedFor}”</b><span>{articles.length} results · {provider}</span></div>}
    {articles.length > 0 && <div className="research-results">
      {articles.map((article,index)=><article className="research-source" key={article.url}>
        <div className="research-source-number">{index+1}</div>
        <div><a href={article.url} target="_blank" rel="noopener noreferrer">{article.title} <ArrowUpRight size={13}/></a><small>{article.source || "Publisher unavailable"} · {article.publishedAt || "Publication time unavailable"}</small></div>
      </article>)}
    </div>}
    {searchedFor && !busy && articles.length === 0 && !error && <div className="empty-projects"><BookOpen size={28}/><h2>No source records returned</h2><p>Try a broader topic or search again later.</p></div>}
    {articles.length > 0 && <section className="research-brief">
      <div className="research-brief-title"><div><Microscope size={17}/><b>Source-based brief</b></div><button onClick={createSummary} disabled={summarizing}>{summarizing ? <LoaderCircle size={14} className="spin"/> : <Sparkles size={14}/>} {summarizing ? "Preparing…" : "Create brief"}</button></div>
      {summaryError && <p className="apierror">{summaryError}</p>}
      {summary && <div className="research-summary"><MarkdownMessage content={summary}/></div>}
      {!summary && !summaryError && <p>Generate a concise synthesis from the source records above. Always open the original articles to verify important claims.</p>}
    </section>}
  </div>;
}
