"use client";

// =============================================================================
//  AI CONTENT STUDIO — MANAGEMENT ROUTE PAGE
//  src/app/(dashboard)/management/content-studio/page.tsx
//
//  Design Decisions:
//  - Conforms strictly to OpenIdear admin panel design system and layout.
//  - Desktop first, tablet, and mobile responsive.
//  - Fully manages empty, generating, success, error, and regeneration states.
// =============================================================================

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Menu,
  FileText,
  Folder,
  AlertTriangle,
  Settings,
  Users,
  BookText,
  BookOpen,
  PanelLeftClose,
  PanelLeft,
  Lightbulb,
  Mail,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import Logo from "@/components/common/Logo";
import {
  useContentStudio,
  ContentStudioHeader,
  ContentStudioInputCard,
  ContentStudioIdeasGrid,
  ContentStudioGridSkeleton,
  ContentStudioEmptyState,
  ContentStudioErrorState,
  ContentBriefEditor,
  ContentOutlineEditor,
  ArticleWritingProgress,
  ContentIntelligenceSection,
} from "@/features/content-studio";
import { AdminHeaderActions } from "@/components/admin/AdminHeaderActions";
import { FixedAIModelDock } from "@/features/ai/components/FixedAIModelDock";

export default function ContentStudioPage() {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // On phones the sidebar is an overlay, so it starts closed.
  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) setSidebarOpen(false);
  }, []);

  const {
    step,
    setStep,
    topic,
    setTopic,
    language,
    setLanguage,
    contentGoal,
    setContentGoal,
    numberOfIdeas,
    setNumberOfIdeas,
    ideas,
    selectedIdeaIds,
    selectedIdeas,
    isIdeaSelected,
    toggleSelectIdea,
    selectAll,
    deselectAll,
    isGenerating,
    isError,
    errorMessage,
    hasGenerated,
    intelligence,
    generateIdeas,
    regenerateIdeas,
    currentIdea,
    currentBrief,
    activeIdeaIndex,
    setActiveIdeaIndex,
    isGeneratingBrief,
    availableCategories,
    updateCurrentBriefField,
    regenerateBriefSuggestions,
    briefError,
    proceedToBrief,
    backToIdeas,
    proceedToOutline,
    currentOutline,
    isGeneratingOutline,
    regenerateOutline,
    updateOutlineTitle,
    updateOutlineOpening,
    updateOutlineIntroduction,
    updateOutlineConclusion,
    updateSectionHeading,
    updateSectionPurpose,
    reorderSections,
    addSection,
    deleteSection,
    addKeyPoint,
    updateKeyPoint,
    deleteKeyPoint,
    addFaqItem,
    updateFaqItem,
    deleteFaqItem,
    createCustomIdea,
    backToBrief,
    backToOutline,
    writingStages,
    streamChunkText,
    generateArticle,
    enableResearch,
    setEnableResearch,
    enableFactCheck,
    setEnableFactCheck,
    enableAEO,
    setEnableAEO,
    enableEditorPass,
    setEnableEditorPass,
    openInNewTab,
    setOpenInNewTab,
    completedArticle,
  } = useContentStudio();

  // Management Sidebar items conforming to OpenIdear dashboard navigation
  const menuItems = [
    { id: "categories", label: "Categories", icon: Folder, href: "/management" },
    { id: "topics", label: "Topics", icon: Lightbulb, href: "/management" },
    { id: "posts", label: "Ideas & Posts", icon: FileText, href: "/management" },
    {
      id: "content-studio",
      label: "AI Content Studio",
      icon: Sparkles,
      href: "/management/content-studio",
      isCurrent: true,
      badge: "AI",
    },
    { id: "users", label: "Users", icon: Users, href: "/management" },
    { id: "series", label: "Series", icon: BookText, href: "/management" },
    { id: "courses", label: "Courses", icon: BookOpen, href: "/management/my-courses" },
    { id: "course-categories", label: "Course Categories", icon: Folder, href: "/management" },
    { id: "reports", label: "Violation Reports", icon: AlertTriangle, href: "/management" },
    { id: "support", label: "Support Inbox", icon: Mail, href: "/management" },
    { id: "contributions", label: "Contributions", icon: MessageSquare, href: "/management" },
    { id: "settings", label: "Settings", icon: Settings, href: "/management" },
  ];

  return (
    <div className="flex h-screen bg-muted/30 text-foreground overflow-hidden">
      {/* Sidebar */}
      <aside
        className={`
          ${sidebarOpen ? "w-64" : "w-[72px]"} 
          bg-card border-r border-border 
          transition-all duration-300 ease-in-out
          flex flex-col flex-shrink-0
          max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40
          ${!sidebarOpen ? "max-md:-translate-x-full" : ""}
        `}
      >
        {/* Logo */}
        <Link
          href="/management"
          className="h-16 flex items-center gap-3 px-4 border-b border-border flex-shrink-0 group hover:bg-muted/40 transition-colors cursor-pointer"
          title="OpenIdear Management Panel"
        >
          <div className="w-9 h-9 flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-105">
            <Logo size={34} className="w-8.5 h-8.5 object-contain drop-shadow-xs" />
          </div>
          {sidebarOpen && (
            <div className="min-w-0">
              <div className="flex items-center tracking-tight leading-none">
                <span className="font-bold text-[17px] text-primary">Open</span>
                <span className="font-bold text-[17px] text-foreground">Idear</span>
              </div>
              <p className="text-2xs uppercase font-semibold text-muted-foreground/80 tracking-wider mt-1">
                Admin Panel
              </p>
            </div>
          )}
        </Link>

        {/* Navigation */}
        <nav className="flex-1 py-3 px-3 overflow-y-auto">
          <div className="space-y-0.5">
            {menuItems.map((item) => {
              const isActive = item.isCurrent;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => {
                    if (item.id === "content-studio") {
                      setStep("ideas");
                    }
                  }}
                  className={`
                    w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-left
                    transition-all duration-150 text-[13.5px] font-medium
                    focus:outline-none focus-visible:ring-2 focus-visible:ring-ring
                    ${
                      isActive
                        ? "bg-primary/10 text-primary border-l-[3px] border-primary pl-[9px]"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground border-l-[3px] border-transparent pl-[9px]"
                    }
                  `}
                  title={!sidebarOpen ? item.label : undefined}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <item.icon
                      size={18}
                      className={
                        isActive ? "text-primary" : "text-muted-foreground"
                      }
                    />
                    {sidebarOpen && (
                      <span className="truncate">{item.label}</span>
                    )}
                  </div>
                  {sidebarOpen && item.badge && (
                    <span className="text-2xs font-bold px-1.5 py-0.5 rounded bg-primary/20 text-primary uppercase">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </nav>

        {/* Bottom Section */}
        <div className="border-t border-border p-3 flex-shrink-0">
          <button
            type="button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors text-[13.5px] font-medium cursor-pointer"
            title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
          >
            {sidebarOpen ? (
              <PanelLeftClose size={18} />
            ) : (
              <PanelLeft size={18} />
            )}
            {sidebarOpen && <span>Collapse</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-30 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <header className="h-16 bg-card border-b border-border px-4 lg:px-8 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors md:hidden"
              aria-label="Toggle sidebar"
            >
              <Menu size={20} />
            </button>
            <div>
              <h2 className="text-lg font-semibold text-foreground leading-tight flex items-center gap-2">
                <span>AI Content Studio</span>
                <span className="text-2xs font-bold px-1.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                  Strategy Agent
                </span>
              </h2>
              <p className="text-xs text-muted-foreground hidden sm:block">
                Brainstorm ideas, analyze content clusters, and plan long-term content strategy with AI
              </p>
            </div>
          </div>

          <AdminHeaderActions />
        </header>

        {/* Scrollable Body */}
        <main className="flex-1 p-4 lg:p-8 overflow-y-auto space-y-7">
          <div className="max-w-6xl mx-auto space-y-7">
            {/* Page Header */}
            <ContentStudioHeader step={step} onStepChange={setStep} />

            {/* User Governance Banner: Explicit Human-in-the-Loop Control */}
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-border/70 bg-card/60 text-xs text-muted-foreground shadow-2xs">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>
                  <strong>Content Governance:</strong> AI Strategist recommends clusters & drafts outlines. You retain complete approval & publishing control in OpenIdear Editor.
                </span>
              </div>
              <span className="text-[11px] font-semibold text-foreground/80 hidden sm:inline px-2 py-0.5 rounded bg-muted/60 border border-border/40">
                Autonomous Publishing: Disabled
              </span>
            </div>

            {/* Step 1: Idea Generation & Selection */}
            {step === "ideas" && (
              <>
                {/* Input Card */}
                <ContentStudioInputCard
                  topic={topic}
                  setTopic={setTopic}
                  language={language}
                  setLanguage={setLanguage}
                  contentGoal={contentGoal}
                  setContentGoal={setContentGoal}
                  numberOfIdeas={numberOfIdeas}
                  setNumberOfIdeas={setNumberOfIdeas}
                  isGenerating={isGenerating}
                  onGenerate={() => generateIdeas()}
                />

                {/* State Dispatcher: Generating vs Error vs Success vs Empty */}
                {isGenerating && (
                  <ContentStudioGridSkeleton count={numberOfIdeas} />
                )}

                {!isGenerating && isError && (
                  <ContentStudioErrorState
                    errorMessage={errorMessage}
                    onRetry={() => generateIdeas()}
                  />
                )}

                {!isGenerating && !isError && hasGenerated && ideas.length > 0 && (
                  <div className="space-y-6">
                    {intelligence && (
                      <ContentIntelligenceSection
                        intelligence={intelligence}
                        topic={topic}
                        onSelectGap={(gap) => {
                          setTopic(gap);
                          generateIdeas(gap);
                        }}
                      />
                    )}

                    <ContentStudioIdeasGrid
                      ideas={ideas}
                      selectedIdeaIds={selectedIdeaIds}
                      isIdeaSelected={isIdeaSelected}
                      onToggleIdea={toggleSelectIdea}
                      onSelectAll={selectAll}
                      onDeselectAll={deselectAll}
                      onRegenerate={regenerateIdeas}
                      isGenerating={isGenerating}
                      onContinue={proceedToBrief}
                    />
                  </div>
                )}

                {!isGenerating && !isError && !hasGenerated && (
                  <ContentStudioEmptyState />
                )}
              </>
            )}

            {/* Step 2: Content Brief Editor */}
            {step === "brief" && currentIdea && (
              <ContentBriefEditor
                idea={currentIdea}
                brief={currentBrief}
                isLoadingBrief={isGeneratingBrief}
                briefError={briefError}
                onUpdateField={updateCurrentBriefField}
                onRegenerateSuggestions={regenerateBriefSuggestions}
                onBack={backToIdeas}
                onProceedToOutline={proceedToOutline}
                selectedIdeas={selectedIdeas}
                activeIdeaIndex={activeIdeaIndex}
                onSelectIdeaIndex={setActiveIdeaIndex}
                availableCategories={availableCategories}
                language={language}
              />
            )}

            {/* Step 3: Content Outline Editor */}
            {step === "outline" && currentIdea && (
              <ContentOutlineEditor
                selectedIdeas={selectedIdeas}
                activeIdeaIndex={activeIdeaIndex}
                onSelectIdeaIndex={setActiveIdeaIndex}
                outline={currentOutline}
                brief={currentBrief}
                isGeneratingOutline={isGeneratingOutline}
                onRegenerateOutline={regenerateOutline}
                onCreateCustomIdea={createCustomIdea}
                onUpdateTitle={updateOutlineTitle}
                onUpdateOpening={updateOutlineOpening}
                onUpdateIntroduction={updateOutlineIntroduction}
                onUpdateConclusion={updateOutlineConclusion}
                onUpdateSectionHeading={updateSectionHeading}
                onUpdateSectionPurpose={updateSectionPurpose}
                onReorderSections={reorderSections}
                onAddSection={addSection}
                onDeleteSection={deleteSection}
                onAddKeyPoint={addKeyPoint}
                onUpdateKeyPoint={updateKeyPoint}
                onDeleteKeyPoint={deleteKeyPoint}
                onAddFaqItem={addFaqItem}
                onUpdateFaqItem={updateFaqItem}
                onDeleteFaqItem={deleteFaqItem}
                onBack={backToBrief}
                onGenerateArticle={generateArticle}
                enableResearch={enableResearch}
                onToggleResearch={setEnableResearch}
                enableFactCheck={enableFactCheck}
                onToggleFactCheck={setEnableFactCheck}
                enableAEO={enableAEO}
                onToggleAEO={setEnableAEO}
                enableEditorPass={enableEditorPass}
                onToggleEditorPass={setEnableEditorPass}
              />
            )}

            {/* Step 4: Article Writing Progress */}
            {step === "writing" && currentIdea && (
              <ArticleWritingProgress
                idea={currentIdea}
                stages={writingStages}
                streamChunkText={streamChunkText}
                completedArticle={completedArticle}
                openInNewTab={openInNewTab}
                onToggleOpenInNewTab={setOpenInNewTab}
                onCancel={backToOutline}
                onBackToOutline={backToOutline}
                onBackToBrief={backToBrief}
                onBackToIdeas={backToIdeas}
                onRetry={generateArticle}
              />
            )}
          </div>
        </main>
      </div>

      {/* Fixed Bottom-Left AI Model Selector Dock */}
      <FixedAIModelDock className={sidebarOpen ? "lg:left-[17.5rem]" : ""} />
    </div>
  );
}
