/* Data Shelf – The Odin Project "Library" project
   Lesson: Objects and Object Constructors
   Look for "ODIN:" comments to find each concept from the lesson. */

// ODIN: all books are stored in one array of objects – the page is drawn from it
const myLibrary = [];

// ODIN: object constructor – call it with `new Book(...)`
function Book(title, author, pages, read, topic = "Other") {
  // ODIN: new.target is undefined when someone forgets `new`
  if (!new.target) throw new Error('Use "new" to create a Book');
  this.id = crypto.randomUUID(); // ODIN: unique, stable id for every book
  this.title = title;
  this.author = author;
  this.pages = Number(pages);
  this.read = Boolean(read);
  this.topic = topic;
  this.added = Date.now();
}

// ODIN: methods live on the prototype, so all books share one copy
Book.prototype.toggleRead = function () {
  this.read = !this.read;
};
Book.prototype.info = function () {
  return `${this.title} by ${this.author}, ${this.pages} pages, ${this.read ? "read" : "not read yet"}`;
};

/* ---------- data functions (no DOM code here) ---------- */
function addBookToLibrary(title, author, pages, read, topic) {
  const book = new Book(title, author, pages, read, topic);
  myLibrary.push(book);
  return book;
}
function removeBook(id) {
  const i = myLibrary.findIndex((b) => b.id === id);
  if (i !== -1) myLibrary.splice(i, 1);
}
function findBook(id) {
  return myLibrary.find((b) => b.id === id);
}
// small "analysis" of the array – the numbers for the KPI tiles
function getStats() {
  const read = myLibrary.filter((b) => b.read);
  return {
    books: myLibrary.length,
    read: read.length,
    pagesRead: read.reduce((sum, b) => sum + b.pages, 0),
    percent: myLibrary.length ? Math.round((read.length / myLibrary.length) * 100) : 0,
  };
}

/* ---------- display (the only part that touches the page) ---------- */
const libraryEl = document.getElementById("library");
const emptyEl = document.getElementById("empty");
const sortSelect = document.getElementById("sortSelect");
const searchInput = document.getElementById("searchInput");
let filter = "all";

function visibleBooks() {
  const term = searchInput.value.trim().toLowerCase();
  let list = myLibrary
    .filter((b) => filter === "all" || (filter === "read" ? b.read : !b.read))
    .filter((b) => !term || (b.title + " " + b.author).toLowerCase().includes(term));
  const sorters = {
    added: (a, b) => a.added - b.added,
    title: (a, b) => a.title.localeCompare(b.title),
    pages: (a, b) => b.pages - a.pages,
  };
  return [...list].sort(sorters[sortSelect.value]); // copy, so myLibrary keeps its order
}

function displayBooks() {
  libraryEl.textContent = ""; // clear and redraw from the array
  const list = visibleBooks();
  emptyEl.hidden = list.length > 0;

  list.forEach((book) => {
    const card = document.createElement("article");
    card.className = "book " + (book.read ? "is-read" : "not-read");
    card.dataset.id = book.id; // ODIN: data-id links the card to its Book object

    // textContent (not innerHTML) so typed text can never become HTML
    const topic = document.createElement("span"); topic.className = "topic"; topic.textContent = book.topic;
    const h3 = document.createElement("h3"); h3.textContent = book.title;
    const author = document.createElement("p"); author.className = "author"; author.textContent = book.author;
    const meta = document.createElement("p"); meta.className = "meta";
    meta.innerHTML = `${book.pages} pages · <span class="status">${book.read ? "✓ Read" : "To read"}</span>`;

    const actions = document.createElement("div"); actions.className = "actions";
    actions.innerHTML = `<button type="button" class="toggle">${book.read ? "Mark unread" : "Mark read"}</button>
                         <button type="button" class="remove" aria-label="Remove ${book.title.replace(/"/g, "")}">Remove</button>`;
    card.append(topic, h3, author, meta, actions);
    libraryEl.append(card);
  });
  displayStats();
}

function displayStats() {
  const s = getStats();
  document.getElementById("statBooks").textContent = s.books;
  document.getElementById("statRead").textContent = s.read;
  document.getElementById("statPages").textContent = s.pagesRead.toLocaleString("en");
  document.getElementById("statPercent").textContent = `${s.percent} % of books finished`;
  const bar = document.getElementById("progressBar");
  bar.setAttribute("aria-valuenow", s.percent);
  bar.querySelector("i").style.width = s.percent + "%";
}

/* ---------- events ---------- */
// ODIN: event delegation – one listener handles every card's buttons
libraryEl.addEventListener("click", (e) => {
  const card = e.target.closest(".book");
  if (!card) return;
  if (e.target.matches(".toggle")) findBook(card.dataset.id).toggleRead();
  if (e.target.matches(".remove")) removeBook(card.dataset.id);
  displayBooks();
});

document.querySelectorAll(".chip").forEach((chip) =>
  chip.addEventListener("click", () => {
    filter = chip.dataset.filter;
    document.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === chip));
    displayBooks();
  })
);
sortSelect.addEventListener("change", displayBooks);
searchInput.addEventListener("input", displayBooks);

// ODIN: <dialog> with showModal() for the "New book" form
const dialog = document.getElementById("bookDialog");
const form = document.getElementById("bookForm");
document.getElementById("newBookBtn").addEventListener("click", () => dialog.showModal());
document.getElementById("cancelBtn").addEventListener("click", () => { form.reset(); dialog.close(); });

form.addEventListener("submit", (e) => {
  e.preventDefault(); // ODIN: stop the form being sent – JavaScript adds the book instead
  const d = new FormData(form);
  addBookToLibrary(d.get("title").trim(), d.get("author").trim(), d.get("pages"), d.get("read") === "on", d.get("topic"));
  form.reset();
  dialog.close();
  displayBooks();
});

/* ---------- starting books (so the page is not empty) ---------- */
addBookToLibrary("Automate the Boring Stuff with Python", "Al Sweigart", 592, true, "Programming");
addBookToLibrary("The Linux Command Line", "William Shotts", 504, true, "Linux");
addBookToLibrary("The Phoenix Project", "Gene Kim, Kevin Behr, George Spafford", 345, false, "IT operations");
addBookToLibrary("Learning SQL", "Alan Beaulieu", 377, false, "Databases");
addBookToLibrary("Eloquent JavaScript", "Marijn Haverbeke", 472, false, "Programming");
displayBooks();

// make the constructor easy to try in the browser console: new Library.Book(...)
window.Library = { Book, myLibrary, addBookToLibrary, removeBook, getStats };
