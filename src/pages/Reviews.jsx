import React, { useState, useEffect } from "react";
import { doc, onSnapshot, collection, deleteDoc, query, where } from "firebase/firestore";
import { displayMusic } from "../catalog/reference.ts";
import { useSpotifyMetadata } from "../catalog/useSpotifyMetadata";
import SpotifyLink from "../catalog/SpotifyLink.jsx";
import { communitySessionsEnabled, db } from "../firebase/config.js";
import { addReply, removeReply, saveReview, setReaction } from "../community/interactions";
import { useCatalogResults } from "../catalog/useCatalogResults";
import CatalogFeedback from "../catalog/CatalogFeedback.jsx";
import { useAuth } from "../context/useAuth.js";
import EmojiPicker from "emoji-picker-react";
import { Link, useSearchParams } from "react-router-dom";
import { motion as Motion, AnimatePresence } from "framer-motion";

const StarIcon = ({ filled, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  </svg>
);

export const Reviews = () => {
  const { user, isAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const legacyArchive = params.get("legacy") === "1";
  const requestedSession = legacyArchive ? null : params.get("session");
  const legacyArtist = params.get("artist") || "";
  const [activeArtist, setActiveArtist] = useState(null);
  const [selectedSession, setSelectedSession] = useState(null);
  const [reviewSnapshot, setReviewSnapshot] = useState(null);
  const [actionError, setActionError] = useState("");
  const [readError, setReadError] = useState(null);
  const [replyPending, setReplyPending] = useState(false);
  const sessionId = communitySessionsEnabled && !legacyArchive
    ? requestedSession || activeArtist?.sessionId
    : undefined;
  const validSession = !requestedSession || (communitySessionsEnabled && /^[a-zA-Z0-9]{20}$/.test(requestedSession));
  const currentArtist = requestedSession && !legacyArchive
    ? (selectedSession?.id === requestedSession ? selectedSession.artist : null)
    : activeArtist;
  const canWriteReview = !legacyArchive && currentArtist?.name && (!requestedSession || requestedSession === activeArtist?.sessionId);
  const [usersData, setUsersData] = useState({});

  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");

  const [favoriteTracks, setFavoriteTracks] = useState([]);
  const [trackQuery, setTrackQuery] = useState("");
  const { items: trackResults, status: trackStatus, retry: trackRetry } = useCatalogResults("track", trackQuery);

  const [favoriteAlbum, setFavoriteAlbum] = useState(null);
  const [albumQuery, setAlbumQuery] = useState("");
  const { items: albumResults, status: albumStatus, retry: albumRetry } = useCatalogResults("album", albumQuery);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const [activeCommentReviewId, setActiveCommentReviewId] = useState(null);
  const [replyText, setReplyText] = useState("");

  const [emojiPickerReviewId, setEmojiPickerReviewId] = useState(null);

  useEffect(() => {
    if (!user) return;
    const unsubArtist = onSnapshot(doc(db, "globals", "general"), (snapshot) => {
      setActiveArtist(snapshot.data() ?? null);
    }, () => setActionError("No se pudo cargar la selecci?n actual."));
    const unsubUsers = onSnapshot(collection(db, "users"), (snapshot) => {
      const map = {};
      snapshot.forEach(doc => { map[doc.id] = doc.data(); });
      setUsersData(map);
    });
    return () => { unsubArtist(); unsubUsers(); };
  }, [user]);

  useEffect(() => {
    if (!user || !requestedSession || !validSession || legacyArchive) return;
    return onSnapshot(doc(db, "weeklySessions", requestedSession), (snapshot) => {
      setSelectedSession({ id: requestedSession, artist: snapshot.data() ?? null });
    }, () => setReadError({ scope: requestedSession }));
  }, [user, requestedSession, validSession, legacyArchive]);

  useEffect(() => {
    if (!user || !validSession || (!legacyArchive && !sessionId && !activeArtist?.name)) return;
    const entries = collection(db, "reviews");
    const source = sessionId ? query(entries, where("sessionId", "==", sessionId)) : entries;
    return onSnapshot(source, (snapshot) => {
      setReviewSnapshot({ scope: sessionId, reviews: snapshot.docs.map(d => ({ ...d.data(), id: d.id })) });
    }, () => setReadError({ scope: sessionId }));
  }, [user, sessionId, validSession, legacyArchive, activeArtist?.name]);

  const reviews = reviewSnapshot?.scope === sessionId ? reviewSnapshot?.reviews ?? [] : [];
  const reviewsReady = reviewSnapshot != null && reviewSnapshot.scope === sessionId;
  const legacyReviews = sessionId ? [] : reviews.filter(review => !review.sessionId);
  const legacyArtists = legacyArchive
    ? [...new Set(legacyReviews.map(review => review.artistName).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"))
    : [];
  const artistReviews = (sessionId ? reviews : legacyReviews
    .filter(review => legacyArchive ? !legacyArtist || review.artistName === legacyArtist : review.artistName === currentArtist?.name))
    .sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));

  const metadata = useSpotifyMetadata([favoriteAlbum, ...favoriteTracks,
    ...artistReviews.flatMap(review => [review.favoriteAlbum, ...(review.favoriteTracks ?? [])])]);
  const draftAlbum = favoriteAlbum && displayMusic(favoriteAlbum, metadata, "album");

  // Include review identity to load the initial snapshot without overwriting a draft
  // when another member reacts or comments on the same review.
  const myReview = canWriteReview ? artistReviews.find(review => review.userId === user?.uid) : null;
  const [loadedDraft, setLoadedDraft] = useState(null);
  const draftKey = JSON.stringify([user?.uid, sessionId, currentArtist?.name, myReview?.id]);
  if (draftKey !== loadedDraft) {
    setLoadedDraft(draftKey);
    setRating(myReview?.rating || 0);
    setComment(myReview?.comment || "");
    setFavoriteTracks(myReview?.favoriteTracks || []);
    setFavoriteAlbum(myReview?.favoriteAlbum || null);
  }

  const addTrack = (track) => {
    if (favoriteTracks.length >= 3) return alert("Solo puedes elegir 3 canciones top.");
    if (favoriteTracks.some(t => (t.id && t.id === track.id) || (t.name && t.name === track.name))) return;
    setFavoriteTracks([...favoriteTracks, track]);
    setTrackQuery("");
  };

  const removeTrack = (index) => {
    setFavoriteTracks(favoriteTracks.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user || !canWriteReview || !reviewsReady || rating === 0 || isSubmitting) return;
    setActionError("");
    setIsSubmitting(true);
    try {
      await saveReview(db, {
        artistName: currentArtist.name,
        ...(sessionId && { sessionId }),
        userId: user.uid,
        userName: user.displayName || "Usuario",
        rating,
        comment: comment.trim(),
        favoriteTracks,
        favoriteAlbum,
      }, myReview?.id);
    } catch (error) {
      setActionError("No se pudo guardar la rese?a.");
      console.error(error);
    } finally { setIsSubmitting(false); }
  };

  const handleDelete = async (reviewId) => {
    if (!window.confirm("?Eliminar esta rese?a?")) return;
    setActionError("");
    try { await deleteDoc(doc(db, "reviews", reviewId)); }
    catch { setActionError("No se pudo eliminar la rese?a."); }
  };

  const handleReaction = async (reviewId, { emoji }, reactions) => {
    if (!user) return;
    setActionError("");
    try {
      await setReaction(db, "reviews", reviewId, emoji, user.uid, !reactions[emoji]?.includes(user.uid));
      setEmojiPickerReviewId(null);
    } catch { setActionError("No se pudo actualizar la reacci?n."); }
  };

  const handleAddComment = async (reviewId) => {
    const text = replyText.trim();
    if (!text || !user || replyPending) return;
    setActionError("");
    setReplyPending(true);
    try {
      await addReply(db, reviewId, user, text);
      setReplyText(value => value.trim() === text ? "" : value);
    } catch { setActionError("No se pudo publicar la respuesta."); }
    finally { setReplyPending(false); }
  };

  const handleDeleteComment = async (reviewId, reply) => {
    if (!user) return;
    setActionError("");
    try { await removeReply(db, reviewId, reply, user.uid, isAdmin); }
    catch { setActionError("No se pudo eliminar la respuesta."); }
  };

  const isArtistValid = legacyArchive || !!currentArtist?.name;
  const isLoadingSession = requestedSession && !legacyArchive && validSession
    && selectedSession?.id !== requestedSession && readError?.scope !== requestedSession;
  const averageRating = artistReviews.length > 0
    ? (artistReviews.reduce((acc, r) => acc + r.rating, 0) / artistReviews.length).toFixed(1)
    : null;

  // Variantes de animación
  const containerVariants = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.1 } }
  };

  const cardVariants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } }
  };

  return (
    <Motion.main
      className="page-container"
      style={{ maxWidth: "900px" }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
    >
      <Motion.div initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "1rem", marginBottom: "1.75rem" }}>
        <div>
          <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 600 }}>Foro de discusión</p>
          <h1 className="page-title" style={{ marginBottom: 0 }}>{legacyArchive ? "Rese?as anteriores" : currentArtist?.name ? `Opiniones: ${currentArtist.name}` : "Opiniones"}</h1>
        </div>
        {averageRating && (
          <Motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ display: "flex", alignItems: "center", gap: "0.6rem", backgroundColor: "var(--bg-card)", border: "1px solid var(--border)", padding: "0.5rem 1rem", borderRadius: "12px", boxShadow: "0 8px 20px rgba(0,0,0,0.3)" }}>
            <span style={{ color: "var(--accent-amber)" }}><StarIcon filled={true} size={20} /></span>
            <span style={{ fontSize: "1.25rem", fontWeight: 800 }}>{averageRating}</span>
            <span style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}>({artistReviews.length})</span>
          </Motion.div>
        )}
      </Motion.div>

      <p><Link to={legacyArchive || requestedSession ? "/reviews" : "/community/sessions"}>
        {legacyArchive || requestedSession ? "Ir al foro actual" : "Ver historial de sesiones"}
      </Link></p>
      {actionError && <p role="alert">{actionError}</p>}
      {readError && readError.scope === sessionId && <p role="alert">No se pudieron cargar todas las rese?as.</p>}
      {legacyArchive && (
        <div style={{ marginBottom: "1.25rem" }}>
          <p>Semana desconocida</p>
          <label>
            Artista{" "}
            <select className="input-field" value={legacyArtist} onChange={event => {
              const artist = event.target.value;
              setParams(artist ? { legacy: "1", artist } : { legacy: "1" });
            }}>
              <option value="">Todos</option>
              {legacyArtists.map(artist => <option key={artist} value={artist}>{artist}</option>)}
            </select>
          </label>
        </div>
      )}

      {!isArtistValid ? (
        <div className="card" style={{ textAlign: "center", padding: "3.5rem" }}><p style={{ color: "var(--text-muted)" }}>{isLoadingSession ? "Cargando sesi?n?" : requestedSession ? "Sesi?n no disponible." : "Sin artista activo."}</p></div>
      ) : (
        <>
          {canWriteReview && <Motion.section initial={{ scale: 0.98, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.1 }} className="card" style={{ marginBottom: "2rem" }}>
            <form onSubmit={handleSubmit}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem", marginBottom: "1.25rem" }}>
                <div>
                  <h3 style={{ fontSize: "1rem", fontWeight: 600 }}>Tu calificación</h3>
                  <p style={{ color: "var(--text-muted)", fontSize: "0.82rem" }}>De 1 a 5 estrellas</p>
                </div>
                <div className="star-rating" onMouseLeave={() => setHoverRating(0)}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Motion.button
                      whileHover={{ scale: 1.2 }}
                      whileTap={{ scale: 0.9 }}
                      key={star}
                      type="button"
                      className={`star-btn ${star <= (hoverRating || rating) ? "active" : ""}`}
                      onClick={() => setRating(star)}
                      onMouseEnter={() => setHoverRating(star)}
                    >
                      <StarIcon filled={star <= (hoverRating || rating)} size={26} />
                    </Motion.button>
                  ))}
                </div>
              </div>

              <textarea className="textarea-field" maxLength={5000} placeholder={`Escribe tu reseña sobre ${currentArtist.name}...`} value={comment} onChange={(e) => setComment(e.target.value)} style={{ marginBottom: "1.25rem" }} />

              {/* Búsqueda de Top 3 Canciones */}
              <div style={{ marginBottom: "1.25rem", borderTop: "1px solid var(--border)", paddingTop: "1.25rem" }}>
                <h3 style={{ fontSize: "0.95rem", fontWeight: 600, marginBottom: "0.4rem" }}>Tus 3 canciones favoritas</h3>
                <div style={{ position: "relative", marginBottom: "0.75rem" }}>
                  <input type="text" className="input-field" maxLength={120} placeholder="Busca una canción en MusicBrainz..." value={trackQuery} onChange={(e) => setTrackQuery(e.target.value)} style={{ width: "100%" }} />
                  <CatalogFeedback status={trackStatus} retry={trackRetry} />
                  <AnimatePresence>
                    {trackResults.length > 0 && (
                      <Motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} style={{ position: "absolute", top: "100%", left: 0, right: 0, background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: "8px", zIndex: 10, marginTop: "4px", maxHeight: "200px", overflowY: "auto", boxShadow: "0 10px 25px rgba(0,0,0,0.6)" }}>
                        {trackResults.map((t, idx) => (
                          <div key={idx} onClick={() => addTrack(t)} style={{ padding: "0.6rem 1rem", display: "flex", alignItems: "center", gap: "0.75rem", cursor: "pointer", borderBottom: "1px solid var(--border)" }} onMouseOver={(e) => e.currentTarget.style.background = "var(--bg-elevated)"} onMouseOut={(e) => e.currentTarget.style.background = "transparent"}>
                            {t.image && <img src={t.image} alt="" style={{ width: "30px", height: "30px", borderRadius: "4px", objectFit: "contain" }} />}
                            <div style={{ fontSize: "0.85rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              <strong>{t.name}</strong> <span style={{ color: "var(--text-muted)" }}>({t.artist})</span><SpotifyLink url={t.url} />
                            </div>
                          </div>
                        ))}
                      </Motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                  <AnimatePresence>
                    {favoriteTracks.map((item, idx) => { const t = displayMusic(item, metadata, "track"); return (
                      <Motion.div key={idx} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} style={{ display: "flex", alignItems: "center", gap: "0.5rem", background: "var(--bg-main)", border: "1px solid var(--border)", padding: "0.35rem 0.75rem", borderRadius: "8px", fontSize: "0.85rem" }}>
                        <span>{idx + 1}. {t.name}</span><SpotifyLink url={t.url} />
                        <button type="button" onClick={() => removeTrack(idx)} style={{ background: "none", border: "none", color: "var(--accent-red)", cursor: "pointer", fontWeight: "bold" }}>×</button>
                      </Motion.div>
                    ); })}
                  </AnimatePresence>
                </div>
              </div>

              {/* Búsqueda de Álbum Favorito */}
              <div style={{ marginBottom: "1.5rem" }}>
                <h3 style={{ fontSize: "0.95rem", fontWeight: 600, marginBottom: "0.4rem" }}>Tu álbum favorito</h3>
                {favoriteAlbum ? (
                  <Motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "var(--bg-main)", border: "1px solid var(--border)", padding: "0.5rem 0.75rem", borderRadius: "8px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", fontSize: "0.85rem" }}>
                      {draftAlbum.image && <img src={draftAlbum.image} alt="" style={{ width: "35px", height: "35px", borderRadius: "4px", objectFit: "contain" }} />}
                      <strong>{draftAlbum.name}</strong><SpotifyLink url={draftAlbum.url} />
                    </div>
                    <button type="button" onClick={() => setFavoriteAlbum(null)} style={{ background: "none", border: "none", color: "var(--accent-red)", cursor: "pointer", fontSize: "0.85rem" }}>Cambiar</button>
                  </Motion.div>
                ) : (
                  <div style={{ position: "relative" }}>
                    <input type="text" className="input-field" maxLength={120} placeholder="Busca un álbum en MusicBrainz..." value={albumQuery} onChange={(e) => setAlbumQuery(e.target.value)} style={{ width: "100%" }} />
                    <CatalogFeedback status={albumStatus} retry={albumRetry} />
                    <AnimatePresence>
                      {albumResults.length > 0 && (
                        <Motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} style={{ position: "absolute", top: "100%", left: 0, right: 0, background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: "8px", zIndex: 10, marginTop: "4px", maxHeight: "200px", overflowY: "auto", boxShadow: "0 10px 25px rgba(0,0,0,0.6)" }}>
                          {albumResults.map((a, idx) => (
                            <div key={idx} onClick={() => { setFavoriteAlbum(a); setAlbumQuery(""); }} style={{ padding: "0.6rem 1rem", display: "flex", alignItems: "center", gap: "0.75rem", cursor: "pointer", borderBottom: "1px solid var(--border)" }} onMouseOver={(e) => e.currentTarget.style.background = "var(--bg-elevated)"} onMouseOut={(e) => e.currentTarget.style.background = "transparent"}>
                              {a.image && <img src={a.image} alt="" style={{ width: "30px", height: "30px", borderRadius: "4px", objectFit: "contain" }} />}
                              <div style={{ fontSize: "0.85rem" }}><strong>{a.name}</strong> <span style={{ color: "var(--text-muted)" }}>({a.artist})</span><SpotifyLink url={a.url} /></div>
                            </div>
                          ))}
                        </Motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <Motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.95 }} type="submit" disabled={!reviewsReady || isSubmitting || rating === 0} className="btn" style={{ backgroundColor: "var(--text-main)", color: "#09090b", fontWeight: 700, padding: "0.75rem 1.5rem" }}>
                  {isSubmitting ? "Guardando..." : "Publicar reseña y selecciones"}
                </Motion.button>
              </div>
            </form>
          </Motion.section>}

          <section>
            <Motion.h4 initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} style={{ fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)", marginBottom: "1rem" }}>
              Reseñas del grupo ({artistReviews.length})
            </Motion.h4>
            {!reviewsReady && !readError && <p role="status">Cargando reseñas…</p>}
            {reviewsReady && artistReviews.length === 0 && <p>Aún no hay reseñas aquí.</p>}

            <Motion.div variants={containerVariants} initial="hidden" animate="show" className="reviews-list">
              <AnimatePresence>
                {artistReviews.map((rev) => {
                  const album = rev.favoriteAlbum && displayMusic(rev.favoriteAlbum, metadata, "album");
                  const tracks = rev.favoriteTracks?.map(item => displayMusic(item, metadata, "track"));
                  const reactions = rev.reactions || {};
                  const commentsList = rev.comments || [];
                  const isReplying = activeCommentReviewId === rev.id;
                  const isPickingEmoji = emojiPickerReviewId === rev.id;
                  const authorProfile = usersData[rev.userId];
                  const authorName = authorProfile?.username || rev.userName;
                  const authorPhoto = authorProfile?.photoURL || null;

                  return (
                    <Motion.article layout variants={cardVariants} exit={{ opacity: 0, scale: 0.95 }} key={rev.id} className="review-card" style={{ position: "relative" }}>
                      <div className="review-header">
                        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                          <Link to={`/user/${rev.userId}`} style={{ display: "flex", alignItems: "center", gap: "0.75rem", textDecoration: "none", color: "inherit" }}>
                            {authorPhoto ? <img src={authorPhoto} alt="" style={{ width: "32px", height: "32px", borderRadius: "50%", objectFit: "cover", border: "1px solid var(--border)" }} onError={(e) => { e.target.onerror = null; e.target.src = `https://ui-avatars.com/api/?name=${authorName}&background=1c1c21&color=fafafa`; }} /> : <div style={{ width: "32px", height: "32px", borderRadius: "50%", backgroundColor: "var(--bg-elevated)", display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid var(--border)", fontSize: "0.9rem" }}>👽</div>}
                            <span style={{ fontWeight: 600, transition: "color 0.2s" }} onMouseOver={(e) => e.target.style.color = "var(--accent-blue)"} onMouseOut={(e) => e.target.style.color = "var(--text-main)"}>{authorName}</span>
                          </Link>
                          <div style={{ display: "inline-flex", gap: "0.15rem", color: "var(--accent-amber)" }}>
                            {[1, 2, 3, 4, 5].map((s) => <StarIcon key={s} filled={s <= rev.rating} size={15} />)}
                          </div>
                        </div>
                        {(isAdmin || rev.userId === user?.uid) && (
                          <button type="button" onClick={() => handleDelete(rev.id)} className="delete-btn" title="Eliminar">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                          </button>
                        )}
                      </div>

                      {legacyArchive && <p style={{ color: "var(--text-muted)" }}>{rev.artistName}</p>}
                      {rev.comment && <p style={{ fontSize: "0.92rem", marginBottom: "1rem", lineHeight: 1.5 }}>{rev.comment}</p>}

                      {(rev.favoriteTracks?.length > 0 || rev.favoriteAlbum) && (
                        <div style={{ background: "rgba(0,0,0,0.2)", border: "1px solid var(--border)", borderRadius: "10px", padding: "0.85rem", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", fontSize: "0.85rem", marginBottom: "1rem" }}>
                          <div>
                            <strong style={{ display: "block", color: "var(--text-muted)", marginBottom: "0.3rem", fontSize: "0.75rem", textTransform: "uppercase" }}>Top 3 Canciones</strong>
                            {tracks?.length ? tracks.map((t, i) => (
                              <div key={i} style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginBottom: "0.2rem" }}>
                                {t.url ? <a href={t.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--text-main)", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "0.35rem" }} onMouseOver={(e) => e.currentTarget.style.color = "var(--accent-green)"} onMouseOut={(e) => e.currentTarget.style.color = "var(--text-main)"}><span>{i + 1}. {t.name}</span></a> : <span>{i + 1}. {t.name}</span>}<SpotifyLink url={t.url} />
                              </div>
                            )) : <span style={{ color: "var(--text-muted)" }}>Ninguna</span>}
                          </div>
                          <div>
                            <strong style={{ display: "block", color: "var(--text-muted)", marginBottom: "0.3rem", fontSize: "0.75rem", textTransform: "uppercase" }}>Álbum Favorito</strong>
                            {album ? (album.url ? <a href={album.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--text-main)", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "0.35rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }} onMouseOver={(e) => e.currentTarget.style.color = "var(--accent-green)"} onMouseOut={(e) => e.currentTarget.style.color = "var(--text-main)"}><span>{album.name}</span></a> : <div>{album.name}</div>) : <span style={{ color: "var(--text-muted)" }}>Ninguno</span>}<SpotifyLink url={album?.url} />
                          </div>
                        </div>
                      )}

                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem", borderTop: "1px solid var(--border)", paddingTop: "0.75rem", position: "relative" }}>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", alignItems: "center" }}>
                          {Object.entries(reactions).filter(([, members]) => members.length > 0).map(([emoji, usersArray]) => {
                            const hasReacted = usersArray.includes(user?.uid);

                            // Fallback inteligente para obtener el nombre real de cada persona
                            const reactorsNames = usersArray.map(uid => {
                              if (uid === user?.uid) return "Tú";
                              const member = usersData[uid];
                              return member?.username || member?.displayName || "Miembro";
                            }).join(", ");

                            return (
                              <Motion.button
                                whileTap={{ scale: 0.85 }}
                                key={emoji}
                                type="button"
                                title={reactorsNames}
                                onClick={() => handleReaction(rev.id, { emoji }, reactions)}
                                style={{
                                  background: hasReacted ? "var(--bg-elevated)" : "var(--bg-main)",
                                  border: `1px solid ${hasReacted ? "var(--accent-blue)" : "var(--border)"}`,
                                  borderRadius: "20px",
                                  padding: "0.2rem 0.6rem",
                                  fontSize: "0.82rem",
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "0.3rem",
                                  color: "var(--text-main)"
                                }}
                              >
                                <span>{emoji}</span>
                                <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 600 }}>
                                  {usersArray.length}
                                </span>
                              </Motion.button>
                            );
                          })}

                          <div style={{ position: "relative", display: "inline-block" }}>
                            <Motion.button whileTap={{ scale: 0.9 }} type="button" onClick={() => setEmojiPickerReviewId(isPickingEmoji ? null : rev.id)} title="Agregar emoji" style={{ background: "var(--bg-main)", border: "1px dashed var(--border)", borderRadius: "20px", padding: "0.2rem 0.65rem", fontSize: "0.8rem", cursor: "pointer", color: "var(--text-muted)" }}>+ 😊</Motion.button>
                            <AnimatePresence>
                              {isPickingEmoji && (
                                <Motion.div initial={{ opacity: 0, y: 10, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.95 }} style={{ position: "absolute", bottom: "125%", left: 0, zIndex: 50, boxShadow: "0 10px 25px rgba(0,0,0,0.6)", borderRadius: "12px" }}>
                                  <EmojiPicker theme="dark" onEmojiClick={(emojiData) => handleReaction(rev.id, emojiData, reactions)} width={300} height={380} />
                                </Motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>

                        <button type="button" onClick={() => setActiveCommentReviewId(isReplying ? null : rev.id)} style={{ background: "none", border: "none", color: "var(--accent-blue)", fontSize: "0.85rem", cursor: "pointer", fontWeight: 600 }}>
                          {commentsList.length > 0 ? `Comentarios (${commentsList.length})` : "Comentar"}
                        </button>
                      </div>

                      {/* EXPANSIÓN FLUIDA DE COMENTARIOS */}
                      <AnimatePresence>
                        {isReplying && (
                          <Motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: "hidden" }}>
                            <div style={{ marginTop: "1rem", borderTop: "1px dashed var(--border)", paddingTop: "1rem" }}>
                              {commentsList.length > 0 && (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", marginBottom: "1rem" }}>
                                  {commentsList.map((c) => {
                                    const commentProfile = usersData[c.userId];
                                    const commentName = commentProfile?.username || c.userName;
                                    const commentPhoto = commentProfile?.photoURL || null;
                                    return (
                                      <div key={c.id} style={{ background: "var(--bg-main)", padding: "0.6rem 0.85rem", borderRadius: "8px", fontSize: "0.85rem", position: "relative" }}>
                                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.4rem", alignItems: "center" }}>
                                          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                                            {commentPhoto ? <img src={commentPhoto} alt="" style={{ width: "22px", height: "22px", borderRadius: "50%", objectFit: "cover" }} /> : <div style={{ width: "22px", height: "22px", borderRadius: "50%", backgroundColor: "var(--bg-elevated)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.7rem" }}>👽</div>}
                                            <strong style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{commentName}</strong>
                                          </div>
                                          {(isAdmin || c.userId === user?.uid) && (
                                            <button type="button" onClick={() => handleDeleteComment(rev.id, c)} style={{ background: "none", border: "none", color: "var(--accent-red)", cursor: "pointer", fontSize: "0.75rem" }}>Eliminar</button>
                                          )}
                                        </div>
                                        <p style={{ margin: 0, color: "var(--text-main)" }}>{c.text}</p>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                              <div style={{ display: "flex", gap: "0.5rem" }}>
                                <input type="text" className="input-field" placeholder="Escribe una respuesta..." maxLength={2000} value={replyText} onChange={(e) => setReplyText(e.target.value)} style={{ flex: 1, fontSize: "0.85rem", padding: "0.5rem 0.75rem" }} onKeyDown={(e) => { if (e.key === "Enter") handleAddComment(rev.id); }} />
                                <Motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} type="button" disabled={replyPending} onClick={() => handleAddComment(rev.id)} className="btn" style={{ backgroundColor: "var(--accent-blue)", color: "#fff", padding: "0.5rem 1rem", fontSize: "0.85rem" }}>Enviar</Motion.button>
                              </div>
                            </div>
                          </Motion.div>
                        )}
                      </AnimatePresence>
                    </Motion.article>
                  );
                })}
              </AnimatePresence>
            </Motion.div>
          </section>
        </>
      )}
    </Motion.main>
  );
};
