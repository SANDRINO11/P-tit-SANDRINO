import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  ExternalLink,
  GraduationCap,
  Lock,
  PlayCircle,
  Trophy,
} from 'lucide-react';
import {
  platformModulesService,
  type MemberCourse,
  type MemberCourseLesson,
} from '../../lib/platformModulesService';
import { Button } from '../ui/Button';

interface MemberCoursesTabProps {
  userId: string;
  onBack?: () => void;
}

export const MemberCoursesTab: React.FC<MemberCoursesTabProps> = ({ userId, onBack }) => {
  const [courses, setCourses] = useState<MemberCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    platformModulesService
      .getMemberCourses(userId)
      .then((list) => {
        if (active) setCourses(list);
      })
      .catch((err: any) => {
        if (active) setError(err?.message || 'Impossible de charger vos formations.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) || null;
  const allLessons: MemberCourseLesson[] = selectedCourse
    ? selectedCourse.modules.flatMap((m) => m.lessons)
    : [];
  const activeLesson =
    allLessons.find((l) => l.id === selectedLessonId) ||
    (selectedCourse?.lastLessonId
      ? allLessons.find((l) => l.id === selectedCourse.lastLessonId)
      : null) ||
    allLessons[0] ||
    null;

  const openCourse = (course: MemberCourse) => {
    setSelectedCourseId(course.id);
    const flat = course.modules.flatMap((m) => m.lessons);
    const resume = course.lastLessonId
      ? flat.find((l) => l.id === course.lastLessonId)
      : flat.find((l) => !l.completed);
    setSelectedLessonId(resume?.id || flat[0]?.id || null);
  };

  const handleToggleLesson = async (courseId: string, lessonId: string) => {
    setTogglingId(lessonId);
    setError('');
    try {
      const updated = await platformModulesService.toggleCourseLesson(userId, courseId, lessonId);
      setCourses(updated);
    } catch (err: any) {
      setError(err?.message || 'Mise à jour impossible.');
    } finally {
      setTogglingId(null);
    }
  };

  const completedCoursesCount = courses.filter((c) => c.completed).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          {onBack && !selectedCourse && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-navy/70 hover:text-brand-green mb-1 cursor-pointer"
            >
              <ArrowLeft size={14} /> Retour au tableau de bord
            </button>
          )}
          {selectedCourse && (
            <button
              type="button"
              onClick={() => {
                setSelectedCourseId(null);
                setSelectedLessonId(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-navy/70 hover:text-brand-green mb-1 cursor-pointer"
            >
              <ArrowLeft size={14} /> Retour à mes formations
            </button>
          )}
          <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight">
            {selectedCourse ? selectedCourse.title : 'Progression des Formations'}
          </h2>
          <p className="text-xs text-brand-navy/65">
            {selectedCourse
              ? `${selectedCourse.completedCount} / ${selectedCourse.totalLessons} leçons terminées (${selectedCourse.percent} %)`
              : `Suivez vos modules, reprenez là où vous vous êtes arrêté et conservez votre historique d’apprentissage.`}
          </p>
        </div>
        {!selectedCourse && courses.length > 0 && (
          <div className="px-4 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 inline-flex items-center gap-2">
            <Trophy size={15} />
            {completedCoursesCount} formation(s) terminée(s)
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-3xl border border-brand-grey p-10 text-center text-sm text-brand-navy/60 font-semibold">
          Chargement de vos formations...
        </div>
      ) : !selectedCourse ? (
        courses.length === 0 ? (
          <div className="bg-white rounded-3xl border border-brand-grey p-12 text-center space-y-3">
            <GraduationCap size={36} className="mx-auto text-brand-navy/30" />
            <h3 className="text-base font-black text-brand-navy">
              Aucune formation publiée pour le moment
            </h3>
            <p className="text-xs text-brand-navy/65 max-w-md mx-auto">
              Dès que l&apos;administration SANDRINO publie une formation, vous retrouverez ici son accès, ses modules et votre suivi de progression.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {courses.map((course) => (
              <div
                key={course.id}
                className="bg-white rounded-3xl border border-brand-grey overflow-hidden shadow-sm flex flex-col"
              >
                {course.imageUrl && (
                  <img
                    src={course.imageUrl}
                    alt={course.title}
                    className="w-full h-40 object-cover bg-brand-grey"
                  />
                )}
                <div className="p-5 flex-1 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className="px-2.5 py-1 rounded-lg bg-brand-grey text-brand-navy uppercase">
                      {course.category}
                    </span>
                    {course.hasAccess ? (
                      <span className="text-brand-green inline-flex items-center gap-1">
                        <CheckCircle2 size={13} /> Accès actif
                      </span>
                    ) : (
                      <span className="text-amber-700 inline-flex items-center gap-1">
                        <Lock size={13} /> Accès requis
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-black text-brand-navy">{course.title}</h3>
                  {course.description && (
                    <p className="text-xs text-brand-navy/70 line-clamp-2">{course.description}</p>
                  )}

                  {course.hasAccess && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex justify-between text-[11px] font-bold text-brand-navy/75">
                        <span>
                          {course.completedCount}/{course.totalLessons} leçons
                        </span>
                        <span className="text-brand-green tabular-nums">{course.percent} %</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-brand-grey overflow-hidden">
                        <div
                          className="h-full bg-brand-green transition-all"
                          style={{ width: `${course.percent}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="mt-auto pt-3 border-t border-brand-grey">
                    {course.hasAccess ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="w-full rounded-xl text-xs font-extrabold"
                        onClick={() => openCourse(course)}
                      >
                        <PlayCircle size={14} className="mr-1.5" />
                        {course.completed
                          ? 'Revoir la formation'
                          : course.completedCount > 0
                          ? 'Reprendre la formation'
                          : 'Commencer la formation'}
                      </Button>
                    ) : course.linkedProductId ? (
                      <Link to={`/shop/${encodeURIComponent(course.linkedProductId)}`} className="block">
                        <Button variant="outline" size="sm" className="w-full rounded-xl text-xs font-extrabold">
                          <Lock size={13} className="mr-1.5" />
                          Débloquer via la Boutique
                        </Button>
                      </Link>
                    ) : (
                      <Link to="/contact" className="block">
                        <Button variant="outline" size="sm" className="w-full rounded-xl text-xs font-extrabold">
                          <Lock size={13} className="mr-1.5" />
                          Demander l&apos;accès
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Modules & leçons */}
          <div className="lg:col-span-1 bg-white rounded-3xl border border-brand-grey p-5 shadow-sm space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-bold text-brand-navy">
                <span>Progression</span>
                <span className="text-brand-green tabular-nums">{selectedCourse.percent} %</span>
              </div>
              <div className="h-2.5 rounded-full bg-brand-grey overflow-hidden">
                <div
                  className="h-full bg-brand-green transition-all"
                  style={{ width: `${selectedCourse.percent}%` }}
                />
              </div>
            </div>

            <div className="space-y-4">
              {selectedCourse.modules.map((mod) => (
                <div key={mod.id} className="space-y-1.5">
                  <div className="text-xs font-black uppercase tracking-wider text-brand-navy/60">
                    {mod.title}
                  </div>
                  <div className="space-y-1">
                    {mod.lessons.map((les) => {
                      const active = activeLesson?.id === les.id;
                      return (
                        <button
                          key={les.id}
                          type="button"
                          onClick={() => setSelectedLessonId(les.id)}
                          className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                            active
                              ? 'bg-brand-navy text-white'
                              : 'bg-brand-grey/45 text-brand-navy hover:bg-brand-grey'
                          }`}
                        >
                          {les.completed ? (
                            <CheckCircle2
                              size={15}
                              className={active ? 'text-emerald-400 shrink-0' : 'text-brand-green shrink-0'}
                            />
                          ) : (
                            <Circle size={15} className="opacity-45 shrink-0" />
                          )}
                          <span className="truncate flex-1">{les.title}</span>
                          {les.durationLabel && (
                            <span className="text-[10px] opacity-65 shrink-0">
                              {les.durationLabel}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Contenu de la leçon */}
          <div className="lg:col-span-2 space-y-5">
            {activeLesson ? (
              <div className="bg-white rounded-3xl border border-brand-grey p-6 sm:p-8 shadow-sm space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg sm:text-xl font-black text-brand-navy">
                      {activeLesson.title}
                    </h3>
                    {activeLesson.durationLabel && (
                      <div className="text-xs text-brand-navy/55 font-semibold mt-0.5">
                        Durée indicative : {activeLesson.durationLabel}
                      </div>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant={activeLesson.completed ? 'outline' : 'secondary'}
                    size="sm"
                    disabled={togglingId === activeLesson.id}
                    className="rounded-xl text-xs font-extrabold"
                    onClick={() => void handleToggleLesson(selectedCourse.id, activeLesson.id)}
                  >
                    <CheckCircle2 size={14} className="mr-1.5" />
                    {activeLesson.completed ? 'Terminée (annuler)' : 'Marquer comme terminée'}
                  </Button>
                </div>

                {activeLesson.videoUrl && (
                  <a
                    href={activeLesson.videoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-navy text-white text-xs font-bold hover:bg-brand-green transition-colors"
                  >
                    <PlayCircle size={15} />
                    Ouvrir la ressource vidéo
                    <ExternalLink size={13} />
                  </a>
                )}

                <div className="text-sm text-brand-navy/85 leading-relaxed whitespace-pre-line">
                  {activeLesson.content || 'Contenu textuel à consulter.'}
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-3xl border border-brand-grey p-8 text-center text-xs text-brand-navy/60">
                Aucune leçon n&apos;est encore ajoutée à cette formation.
              </div>
            )}

            {selectedCourse.history.length > 0 && (
              <div className="bg-white rounded-3xl border border-brand-grey p-5 shadow-sm space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy">
                  Historique d&apos;apprentissage
                </h4>
                <div className="space-y-2">
                  {selectedCourse.history.slice(0, 8).map((h, i) => (
                    <div
                      key={`${h.lessonId}-${i}`}
                      className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-brand-grey/70 last:border-0"
                    >
                      <span className="font-semibold text-brand-navy truncate">{h.lessonTitle}</span>
                      <span className="text-[11px] text-brand-navy/55 shrink-0">
                        {new Date(h.completedAt).toLocaleDateString('fr-FR')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
