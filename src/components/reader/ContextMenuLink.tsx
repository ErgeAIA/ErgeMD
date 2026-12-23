import ContextMenu from "@/components/context-menu/ContextMenu";
import { getLinkContextMenuItems } from "@/components/context-menu/LinkContextMenu";
import { useContextMenu } from "@/hooks/useContextMenu";
import i18n from "@/i18n";
import { useReaderStore } from "@/stores/readerStore";
import { saveEditedBlockRaw } from "@/utils/blockEditSave";
import { replaceLinkInRaw } from "@/utils/markdownSourceEdit";
import React, { memo, useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import LinkEditModal from "./LinkEditModal";

interface ContextMenuLinkProps
  extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  blockRaw?: string;
  blockStartLine?: number;
  blockEndLine?: number;
}

/**
 * 带右键菜单的链接组件。
 */
const ContextMenuLink: React.FC<ContextMenuLinkProps> = memo((props) => {
  const {
    href,
    children,
    blockRaw,
    blockStartLine,
    blockEndLine,
    ...rest
  } = props;
  const [showEditModal, setShowEditModal] = useState(false);
  const [currentText, setCurrentText] = useState("");
  const [currentHref, setCurrentHref] = useState("");
  const [applied, setApplied] = useState<{
    text: string;
    href: string;
  } | null>(null);
  const {
    menuState,
    menuRef,
    show: showContextMenu,
    hide: hideContextMenu,
    adjustPosition,
  } = useContextMenu();

  useEffect(() => {
    setApplied(null);
  }, [href, blockRaw]);

  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const linkHref = href || "";
      const linkText = e.currentTarget.textContent || "";
      const isExternal =
        linkHref.startsWith("http://") || linkHref.startsWith("https://");

      const items = getLinkContextMenuItems({
        href: linkHref,
        onOpenLink: () => {
          if (isExternal) {
            window.open(linkHref, "_blank", "noopener,noreferrer");
          }
        },
        onCopyLinkAddress: () => {
          navigator.clipboard.writeText(linkHref);
        },
        onEditLink: () => {
          hideContextMenu();
          setCurrentText(linkText);
          setCurrentHref(linkHref);
          setShowEditModal(true);
        },
      });

      showContextMenu(e, items);
    },
    [href, showContextMenu, hideContextMenu],
  );

  const handleSaveLink = useCallback(
    async (text: string, newHref: string): Promise<boolean> => {
      const { addToast } = useReaderStore.getState();
      if (!blockRaw) {
        addToast({ type: "error", message: i18n.t("quickEdit.noMatch") });
        return false;
      }
      if (text === currentText && newHref === currentHref) {
        setShowEditModal(false);
        return true;
      }

      const newRaw = replaceLinkInRaw(
        blockRaw,
        currentText,
        currentHref,
        text,
        newHref,
      );
      if (newRaw === blockRaw) {
        addToast({ type: "warning", message: i18n.t("quickEdit.noMatch") });
        return false;
      }

      const result = await saveEditedBlockRaw({
        raw: blockRaw,
        newRaw,
        startLine: blockStartLine,
        endLine: blockEndLine,
      });
      if (result === "saved") {
        setApplied({ text, href: newHref });
        setShowEditModal(false);
        addToast({
          type: "success",
          message: i18n.t("quickEdit.linkUpdated"),
        });
        return true;
      }
      if (result === "unchanged") {
        setShowEditModal(false);
        return true;
      }
      addToast({
        type: "error",
        message:
          result === "missing"
            ? i18n.t("quickEdit.filePathLost")
            : i18n.t("quickEdit.saveFailed"),
      });
      return false;
    },
    [blockRaw, blockEndLine, blockStartLine, currentHref, currentText],
  );

  const handleCancelEdit = useCallback(() => {
    setShowEditModal(false);
  }, []);

  const displayText = applied ? applied.text : children;
  const displayHref = applied ? applied.href : href;

  return (
    <>
      <a
        href={displayHref}
        style={{
          color: "var(--link, var(--accent-cyan))",
          textDecoration: "none",
          borderBottom: "1px solid transparent",
          transition: "border-color 0.2s ease",
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLElement).style.borderBottomColor =
            "var(--active-border)";
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.borderBottomColor =
            "transparent";
        }}
        onContextMenu={handleContextMenu}
        {...rest}
      >
        {displayText}
      </a>
      {menuState && menuState.visible && (
        <ContextMenu
          menuState={menuState}
          menuRef={menuRef}
          adjustPosition={adjustPosition}
          onClose={hideContextMenu}
        />
      )}
      {showEditModal &&
        createPortal(
          <LinkEditModal
            linkText={currentText}
            linkHref={currentHref}
            onSave={handleSaveLink}
            onCancel={handleCancelEdit}
          />,
          document.body,
        )}
    </>
  );
});

ContextMenuLink.displayName = "ContextMenuLink";

export default ContextMenuLink;
