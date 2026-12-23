"use client";
import React, { useEffect, useState } from "react";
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
import { useRouter } from "next/navigation";
import Logo from "@/components/common/Logo";
import Category from "@/features/categories/components/management/Category";
import CourseCategory from "@/features/categories/components/management/CourseCategory";
import Topic from "@/features/topics/components/management/Topic";
import Post from "@/features/ideas/components/management/Post";
import Report from "./Report";
import UserList from "@/features/users/components/UserList";
import { LoadingOverlay } from "@/components/composed/loading-overlay";
import loadingStore from "@/store/LoadingStore";
import Series from "@/features/series/components/management/Series";
import Courses from "@/features/series/components/management/Courses";
import SupportTicketAdmin from "@/features/users/components/SupportTicketAdmin";
import ContributionAdmin from "@/features/users/components/ContributionAdmin";
import ProductManagement from "@/features/shop/components/admin/ProductManagement";
import CategoryManagement from "@/features/shop/components/admin/CategoryManagement";
import OrderManagement from "@/features/shop/components/admin/OrderManagement";
import CommerceAnalytics from "@/features/shop/components/admin/CommerceAnalytics";
import { Package, Layers, ShoppingBag, BarChart3 } from "lucide-react";
import { AdminHeaderActions } from "@/components/admin/AdminHeaderActions";
import { AdminAISettings } from "@/components/admin/AdminAISettings";

interface MenuItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  href?: string;
  badge?: string;
}

const AdminDashboard = () => {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // On phones the sidebar is an overlay, so it starts closed.
  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) setSidebarOpen(false);
  }, []);
  const [activeTab, setActiveTab] = useState("categories");
  const isLoading = loadingStore((state) => state.isLoading);

  const menuItems: MenuItem[] = [
    { id: "categories", label: "Categories", icon: Folder },
    { id: "topics", label: "Topics", icon: Lightbulb },
    { id: "posts", label: "Ideas & Posts", icon: FileText },
    {
      id: "content-studio",
      label: "AI Content Studio",
      icon: Sparkles,
      href: "/management/content-studio",
      badge: "AI",
    },
    { id: "shop-products", label: "Shop Products", icon: Package, badge: "Shop" },
    { id: "shop-categories", label: "Shop Categories", icon: Layers },
    { id: "shop-orders", label: "Shop Inquiries", icon: ShoppingBag, badge: "Shop" },
    { id: "shop-analytics", label: "Shop Analytics", icon: BarChart3, badge: "Shop" },
    { id: "users", label: "Users", icon: Users },
    { id: "series", label: "Series", icon: BookText },
    { id: "courses", label: "Courses", icon: BookOpen },
    { id: "course-categories", label: "Course Categories", icon: Folder },
    { id: "reports", label: "Violation Reports", icon: AlertTriangle },
    { id: "support", label: "Support Inbox", icon: Mail },
    { id: "contributions", label: "Contributions", icon: MessageSquare },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const renderContent = () => {
    switch (activeTab) {
      case "categories":
        return <Category />;
      case "shop-products":
        return <ProductManagement />;
      case "shop-categories":
        return <CategoryManagement />;
      case "shop-orders":
        return <OrderManagement />;
      case "shop-analytics":
        return <CommerceAnalytics />;
      case "topics":
        return <Topic />;
      case "posts":
        return <Post />;
      case "users":
        return <UserList />;
      case "reports":
        return <Report />;
      case "series":
        return <Series />;
      case "courses":
        return <Courses />;
      case "course-categories":
        return <CourseCategory />;
      case "support":
        return <SupportTicketAdmin />;
      case "contributions":
        return <ContributionAdmin />;
      case "settings":
        return <AdminAISettings />;
      default:

        return (
          <div className="text-muted-foreground text-sm">
            Select an item from the menu
          </div>
        );
    }
  };

  return (
    <div className="flex h-screen bg-muted/30">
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
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    if (item.href) {
                      router.push(item.href);
                    } else {
                      setActiveTab(item.id);
                      if (window.matchMedia("(max-width: 767px)").matches) {
                        setSidebarOpen(false);
                      }
                    }
                  }}
                  className={`
 w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-left
 transition-all duration-150 text-[13.5px] font-medium
 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer
 ${isActive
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
                </button>
              );
            })}
          </div>
        </nav>

        {/* Bottom section */}
        <div className="border-t border-border p-3 flex-shrink-0">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors text-[13.5px] font-medium"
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

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-16 bg-card border-b border-border px-4 lg:px-8 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors md:hidden"
              aria-label="Toggle sidebar"
            >
              <Menu size={20} />
            </button>
            <div>
              <h2 className="text-lg font-semibold text-foreground leading-tight">
                {menuItems.find((item) => item.id === activeTab)?.label}
              </h2>
              <p className="text-xs text-muted-foreground hidden sm:block">
                Manage and monitor{" "}
                {menuItems
                  .find((item) => item.id === activeTab)
                  ?.label.toLowerCase()}
              </p>
            </div>
          </div>

          <AdminHeaderActions onSelectTab={setActiveTab} />
        </header>


        {/* Content */}
        <main className="flex-1 p-4 lg:p-8 overflow-auto">
          <LoadingOverlay isLoading={isLoading} />
          {renderContent()}
        </main>
      </div>
    </div>
  );
};

export default AdminDashboard;
