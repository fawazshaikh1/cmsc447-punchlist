package main

// Deleting a project: an admin only, only with its name typed back, and then
// everything in it goes — including the rows that reach the project through a
// sheet id rather than a foreign key, which the database would otherwise
// leave behind.

import (
	"context"
	"fmt"
	"testing"
)

func deleteProject(b *browser, project int, name string) reply {
	return b.call("DELETE", projectPath(project, ""), map[string]string{"name": name})
}

// rowsForSheets counts what a table still holds for a project's sheets.
func rowsForSheets(t *testing.T, table string, project int) int {
	t.Helper()
	var n int
	q := fmt.Sprintf(`SELECT count(*) FROM %s WHERE sheet_id LIKE $1`, table)
	if err := db.QueryRow(context.Background(), q, fmt.Sprintf("p%d:%%", project)).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

// commentOn is a change record that carries words, as a comment must.
func commentOn(id, annotationID, sheetID string) map[string]any {
	c := changeRecord(id, annotationID, sheetID, "comment", "2026-12-01T10:00:00.000Z")
	c["detail"] = "Still sticking"
	return c
}

func onList(t *testing.T, b *browser, project int) bool {
	t.Helper()
	r := b.call("GET", "/api/projects", nil)
	expect(t, r, 200, "list projects")
	var list []ProjectSummary
	r.json(&list)
	for _, p := range list {
		if p.ID == project {
			return true
		}
	}
	return false
}

func TestOnlyAnAdminWhoTypesTheNameDeletesAProject(t *testing.T) {
	tm := newTeam(t)

	expect(t, deleteProject(tm.power, tm.project, "Team"), 403, "a power collaborator deletes the project")
	expect(t, deleteProject(tm.collab, tm.project, "Team"), 403, "a collaborator deletes the project")
	expect(t, deleteProject(tm.outsider, tm.project, "Team"), 403, "an outsider deletes the project")
	expect(t, deleteProject(tm.admin, tm.project, "team"), 400, "the admin types the name in the wrong case")
	expect(t, deleteProject(tm.admin, tm.project, ""), 400, "the admin types nothing")
	expect(t, tm.admin.call("DELETE", projectPath(tm.project, ""), nil), 400, "the admin sends no name at all")

	if !onList(t, tm.admin, tm.project) || !onList(t, tm.collab, tm.project) {
		t.Fatal("a refused delete should leave the project where it was")
	}
	expect(t, deleteProject(tm.admin, 999999, "Team"), 403, "the admin deletes a project that does not exist")
}

func TestDeletingAProjectRemovesEverythingInItAndNothingElse(t *testing.T) {
	tm := newTeam(t)
	other := tm.admin.newProject("Other")
	otherSheet := sheet(other, "A-101.pdf")

	kept, gone, binned := uid(tm, "kept"), uid(tm, "gone"), uid(tm, "binned")
	expect(t, tm.admin.call("PUT", annotationPath(kept), markup(kept, otherSheet, "pin")), 204, "a pin in the other project")
	expect(t, tm.admin.call("PUT", annotationPath(gone), markup(gone, tm.sheet, "pin")), 204, "a pin in the doomed project")
	expect(t, tm.admin.call("PUT", annotationPath(binned), markup(binned, tm.sheet, "pin")), 204, "another")
	expect(t, tm.admin.call("DELETE", annotationPath(binned), nil), 204, "deleted, so it sits in the trash")
	expect(t, tm.collab.call("POST", sheetPath(tm.sheet, "/changes"),
		commentOn(uid(tm, "c1"), gone, tm.sheet)), 204, "a comment on it")
	expect(t, tm.admin.call("POST", sheetPath(otherSheet, "/changes"),
		commentOn(uid(tm, "c2"), kept, otherSheet)), 204, "a comment in the other project")

	expect(t, deleteProject(tm.admin, tm.project, " Team "), 204, "the admin deletes it, spaces around the name forgiven")

	for _, b := range []*browser{tm.admin, tm.power, tm.collab} {
		if onList(t, b, tm.project) {
			t.Fatalf("%s should no longer see the deleted project", b.user.DisplayName)
		}
	}
	expect(t, tm.collab.call("GET", projectPath(tm.project, "/members"), nil), 403, "a former member reads its people")
	expect(t, tm.admin.call("GET", sheetPath(tm.sheet, "/annotations"), nil), 403, "the admin reads its markups")

	for _, table := range []string{"annotations", "annotation_trash", "change_history"} {
		if n := rowsForSheets(t, table, tm.project); n != 0 {
			t.Fatalf("%s still holds %d row(s) for the deleted project", table, n)
		}
		if n := rowsForSheets(t, table, other); table != "annotation_trash" && n != 1 {
			t.Fatalf("%s should still hold the other project's row, has %d", table, n)
		}
	}
	if !onList(t, tm.admin, other) {
		t.Fatal("the admin's other project should be untouched")
	}
	expect(t, deleteProject(tm.admin, tm.project, "Team"), 403, "deleting it twice")
}
