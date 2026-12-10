package main

import (
	"fmt"
	"net/http"
	"strings"
)

// DELETE /api/projects/{projectID} {name} — admin only, and only with the
// project's name typed back exactly (spaces around it forgiven), so a
// mis-tap cannot delete a project.
//
// The projects row cascades to everything that has a foreign key to it —
// members, drawings, sheet names, photos, media, bookmarks, issues. Markups,
// their history (comments included) and the trash reach a project only
// through the "p{id}:" prefix of their sheet id, so they are deleted here by
// that prefix, in the same transaction. Deleting markups copies them to the
// trash (keep_deleted_annotation), so the trash is cleared after them.
func handleDeleteProject(w http.ResponseWriter, r *http.Request) {
	u, ok := signedIn(w, r)
	if !ok {
		return
	}
	projectID, ok := projectIDParam(w, r)
	if !ok {
		return
	}
	if _, ok := memberOf(w, r, u, projectID, true); !ok {
		return
	}
	var in struct {
		Name string `json:"name"`
	}
	if r.ContentLength == 0 {
		jsonError(w, http.StatusBadRequest, "Type the project's name to delete it.")
		return
	}
	if !decodeJSON(w, r, &in) {
		return
	}

	ctx := r.Context()
	tx, err := db.Begin(ctx)
	if err != nil {
		dbError(w, "delete project", err)
		return
	}
	defer tx.Rollback(ctx)

	var name string
	if err := tx.QueryRow(ctx, `SELECT name FROM projects WHERE id = $1 FOR UPDATE`, projectID).Scan(&name); err != nil {
		dbError(w, "delete project", err)
		return
	}
	if strings.TrimSpace(in.Name) != name {
		jsonError(w, http.StatusBadRequest, "That is not this project's name. Type it exactly as shown to delete the project.")
		return
	}

	sheets := fmt.Sprintf("p%d:%%", projectID)
	for _, q := range []string{
		`DELETE FROM annotations WHERE sheet_id LIKE $1`,
		`DELETE FROM annotation_trash WHERE sheet_id LIKE $1`,
		`DELETE FROM change_history WHERE sheet_id LIKE $1`,
	} {
		if _, err := tx.Exec(ctx, q, sheets); err != nil {
			dbError(w, "delete project", err)
			return
		}
	}
	if _, err := tx.Exec(ctx, `DELETE FROM projects WHERE id = $1`, projectID); err != nil {
		dbError(w, "delete project", err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		dbError(w, "delete project", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
