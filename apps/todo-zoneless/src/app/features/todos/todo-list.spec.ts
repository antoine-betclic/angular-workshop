import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Todo } from '@angular-workshop/shared/models';
import { TagsStore } from '../../core/tags-store';
import { TodoStore } from '../../store/todo-store';
import { TodoList } from './todo-list';

const todo = (id: string, done: boolean): Todo => ({
  id,
  title: `Tâche ${id}`,
  description: '',
  done,
  priority: 'medium',
  dueDate: '2099-01-01',
  tags: [],
  createdAt: '2026-09-01T10:30:00.000Z',
});

describe('TodoList — « Supprimer les terminées »', () => {
  let fixture: ComponentFixture<TodoList>;
  let store: InstanceType<typeof TodoStore>;
  let http: HttpTestingController;
  let root: HTMLElement;

  const button = () =>
    Array.from(
      root.querySelectorAll<HTMLButtonElement>('.toolbar button'),
    ).find(
      (b) => b.textContent?.trim() === 'Supprimer les terminées',
    ) as HTMLButtonElement;
  const dialog = () => root.querySelector('dialog') as HTMLDialogElement;
  const status = () =>
    root.querySelector('[role="status"]')?.textContent?.trim();
  const titles = () =>
    Array.from(root.querySelectorAll('zl-todo-item .title')).map((e) =>
      e.textContent?.trim(),
    );

  /** Ferme la boîte comme le ferait le navigateur (bouton du `<form method="dialog">` ou Échap). */
  function closeDialog(returnValue?: string): void {
    if (returnValue !== undefined) dialog().returnValue = returnValue;
    dialog().open = false;
    dialog().dispatchEvent(new Event('close'));
  }

  const nativeShowModal = HTMLDialogElement.prototype.showModal;
  afterAll(() => (HTMLDialogElement.prototype.showModal = nativeShowModal));

  beforeEach(async () => {
    // jsdom n'implémente pas `showModal()` : on simule l'ouverture.
    HTMLDialogElement.prototype.showModal = vi.fn(function (
      this: HTMLDialogElement,
    ) {
      this.open = true;
    });

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        // Pas de `httpResource` des tags ici : hors sujet pour ces tests.
        { provide: TagsStore, useValue: { byId: signal(new Map()) } },
      ],
    });
    store = TestBed.inject(TodoStore);
    http = TestBed.inject(HttpTestingController);
    store.setAll([todo('1', true), todo('2', false), todo('3', true)]);

    fixture = TestBed.createComponent(TodoList);
    root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('affiche le bouton au-dessus de la liste', () => {
    const list = root.querySelector('.todo-list') as HTMLElement;
    expect(button()).toBeTruthy();
    expect(
      button().compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('demande confirmation dans une boîte de dialogue modale étiquetée', () => {
    button().click();

    expect(dialog().showModal).toHaveBeenCalledTimes(1);
    const title = root.querySelector(
      `#${dialog().getAttribute('aria-labelledby')}`,
    );
    expect(title?.textContent?.trim()).toBe('Supprimer les tâches terminées ?');
    expect(dialog().textContent).toContain('2 tâches terminées');
    expect(dialog().querySelector('[autofocus]')?.textContent?.trim()).toBe(
      'Annuler',
    );
    http.expectNone((req) => req.method === 'DELETE');
  });

  it('supprime toutes les terminées après confirmation et l’annonce', async () => {
    button().click();
    closeDialog('confirm');

    http.expectOne('http://localhost:3000/todos/1').flush(null);
    http.expectOne('http://localhost:3000/todos/3').flush(null);
    await fixture.whenStable();

    expect(titles()).toEqual(['Tâche 2']);
    expect(status()).toBe('2 tâches terminées supprimées.');
  });

  it('ne supprime rien si la confirmation est annulée (bouton ou Échap)', async () => {
    button().click();
    closeDialog('cancel');
    button().click();
    closeDialog(); // Échap : `returnValue` reste vide

    await fixture.whenStable();
    http.expectNone((req) => req.method === 'DELETE');
    expect(titles()).toEqual(['Tâche 1', 'Tâche 2', 'Tâche 3']);
    expect(status()).toBe('');
  });

  it('Échap après une suppression confirmée ne supprime rien', async () => {
    button().click();
    closeDialog('confirm');
    http.expectOne('http://localhost:3000/todos/1').flush(null);
    http.expectOne('http://localhost:3000/todos/3').flush(null);
    store.setAll([todo('2', false), todo('4', true)]);
    await fixture.whenStable();

    button().click();
    closeDialog(); // `returnValue` a été remis à zéro à l'ouverture

    http.expectNone((req) => req.method === 'DELETE');
    expect(store.ids()).toEqual(['2', '4']);
  });

  it('reste désactivé tant qu’une suppression groupée est en cours', async () => {
    button().click();
    closeDialog('confirm');
    await fixture.whenStable();

    expect(button().getAttribute('aria-disabled')).toBe('true');
    button().click();
    expect(dialog().showModal).toHaveBeenCalledTimes(1);

    http.expectOne('http://localhost:3000/todos/1').flush(null);
    http.expectOne('http://localhost:3000/todos/3').flush(null);
  });

  it('rend le focus au bouton à la fermeture de la boîte', () => {
    button().click();
    closeDialog('cancel');

    expect(document.activeElement).toBe(button());
  });

  it('est désactivé (aria-disabled, toujours focusable) sans tâche terminée', async () => {
    expect(button().getAttribute('aria-disabled')).toBe('false');

    store.setAll([todo('2', false)]);
    await fixture.whenStable();

    expect(button().getAttribute('aria-disabled')).toBe('true');
    expect(button().disabled).toBe(false);
    button().click();
    expect(dialog().showModal).not.toHaveBeenCalled();
  });
});
