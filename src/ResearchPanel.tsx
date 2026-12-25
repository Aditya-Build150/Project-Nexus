import { useState, type FormEvent } from "react";
import { ArrowUpRight, BookOpen, LoaderCircle, Microscope, Search, Sparkles } from "lucide-react";
import MarkdownMessage from "./MarkdownMessage";

type Article = { title: string; url: string; source?: string | null; publishedAt?: string | null; language?: string | null; abstract?: string | null; authors?: string[] };
const API_URL = import.meta.env.VITE_NEXUS_API_URL || "";

export default function ResearchPanel() {
  const [query, setQuery] = useState("");
  const [searchType, setSearchType] = useState<"news" | "academic">("news");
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
      const endpoint = searchType === "academic" ? "/api/academic?q=" : "/api/news?q=";
      const response = await fetch(API_URL + endpoint + encodeURIComponent(value), { signal: AbortSignal.timeout(25000) });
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

  function exportBrief() {
    if (!summary) return;
    const sourceLines = articles.map((article, index) =>
      `- [${index + 1}] ${article.title} — ${article.source || "Source"} (${article.publishedAt || "date unavailable"}): ${article.url}`
    ).join("\\n");
    const document = [
      "# Nexus Research Brief",
      "",
      `**Topic:** ${searchedFor}`,
      `**Source type:** ${searchType === "academic" ? "arXiv academic search" : "News search"}`,
      `**Retrieved from:** ${provider}`,
      `**Exported:** ${new Date().toISOString()}`,
      "",
      "## Brief",
      "",
      summary,
      "",
      "## Source records",
      "",
      sourceLines,
      "",
      "Verify important claims by opening the original sources."
    ].join("\\n");
    const blob = new Blob([document], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = window.document.createElement("a");
    anchor.href = url;
    anchor.download = "nexus-research-" + searchedFor.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) + ".md";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function createSummary() {
    if (!articles.length || summarizing) return;
    setSummarizing(true);
    setSummaryError("");
    try {
      const sourceList = articles.map((article, index) => `${index + 1}. ${article.title} | ${article.source || "Source"} | ${article.publishedAt || "Date unavailable"} | ${article.url}${article.authors?.length ? " | Authors: " + article.authors.join(", ") : ""}${article.abstract ? " | Abstract: " + article.abstract : ""}`).join("\n");
      const response = await fetch(API_URL + "/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: `Prepare a concise research brief about "${searchedFor}" using ONLY the source records below. Separate reported findings from uncertainty, do not add facts absent from the source records, and include the exact source URLs next to the points they support. For academic papers, distinguish the authors claims and abstracts from independently verified evidence. If the records do not contain enough information, say so.\n\nSOURCE RECORDS:\n${sourceList}` }]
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
      <p>Search recent reporting or academic papers, inspect original sources, and create a brief grounded in the returned records.</p>
    </div>
    <form className="research-search" onSubmit={searchSources}>
      <Search size={18}/>
      <select value={searchType} onChange={event => setSearchType(event.target.value as "news" | "academic")} aria-label="Research source type">
        <option value="news">Recent news</option>
        <option value="academic">Academic papers (arXiv)</option>
      </select>
      <input value={query} onChange={event => setQuery(event.target.value)} maxLength={120} placeholder={searchType === "academic" ? "Search papers, authors or research topics…" : "Search a topic, technology or current event…"} aria-label="Research topic"/>
      <button type="submit" disabled={!query.trim() || busy}>{busy ? <LoaderCircle size={16} className="spin"/> : <Search size={16}/>} {busy ? "Searching…" : "Search"}</button>
    </form>
    <p className="research-disclosure">{searchType === "academic" ? "Academic search retrieves up to 8 records from the arXiv API. Coverage is limited to arXiv and does not include every journal or conference." : "News search uses GDELT recent-news records, with Google News RSS as a fallback if GDELT times out (up to 8 articles)."}</p>
    {error && <div className="apierror"><b>Search failed</b><p>{error}</p></div>}
    {searchedFor && !busy && <div className="research-results-heading"><b>{searchType === "academic" ? "Papers" : "Sources"} for “{searchedFor}”</b><span>{articles.length} results · {provider}</span></div>}
    {articles.length > 0 && <div className="research-results">
      {articles.map((article,index)=><article className="research-source" key={article.url}>
        <div className="research-source-number">{index+1}</div>
        <div><a href={article.url} target="_blank" rel="noopener noreferrer">{article.title} <ArrowUpRight size={13}/></a><small>{article.authors?.length ? article.authors.join(", ") + " · " : ""}{article.source || "Publisher unavailable"} · {article.publishedAt || "Publication time unavailable"}</small>{article.abstract && <p className="research-abstract">{article.abstract}</p>}</div>
      </article>)}
    </div>}
    {searchedFor && !busy && articles.length === 0 && !error && <div className="empty-projects"><BookOpen size={28}/><h2>No source records returned</h2><p>Try a broader topic or search again later.</p></div>}
    {articles.length > 0 && <section className="research-brief">
      <div className="research-brief-title"><div><Microscope size={17}/><b>Source-based brief</b></div><button onClick={createSummary} disabled={summarizing}>{summarizing ? <LoaderCircle size={14} className="spin"/> : <Sparkles size={14}/>} {summarizing ? "Preparing…" : "Create brief"}</button></div>
      {summaryError && <p className="apierror">{summaryError}</p>}
      {summary && <><div className="research-summary"><MarkdownMessage content={summary}/></div><div className="research-brief-title"><span>Save this brief with its source list</span><button type="button" onClick={exportBrief}>Export Markdown</button></div></>}
      {!summary && !summaryError && <p>Generate a concise synthesis from the source records above. Always open the original articles to verify important claims.</p>}
    </section>}
  </div>;
}
