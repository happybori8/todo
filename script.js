import { initializeApp } from "https://www.gstatic.com/firebasejs/12.11.0/firebase-app.js";
import {
  getDatabase,
  onValue,
  push,
  ref,
  remove,
  set,
  update
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyBIj5dSizwg-6tJVRv5J-GiVTQNwNZ1wrM",
  authDomain: "todo-database-18797.firebaseapp.com",
  projectId: "todo-database-18797",
  storageBucket: "todo-database-18797.firebasestorage.app",
  messagingSenderId: "622185131885",
  appId: "1:622185131885:web:1f6b1a1a1fca06e296f464",
  databaseURL: "https://todo-database-18797-default-rtdb.asia-southeast1.firebasedatabase.app/"
};

const app = initializeApp(firebaseConfig);
const database = getDatabase(app);
const todosRef = ref(database, "todos");

(function () {
  "use strict";

  var form = document.getElementById("todo-form");
  var input = document.getElementById("todo-input");
  var submitButton = document.getElementById("submit-btn");
  var list = document.getElementById("todo-list");
  var emptyMessage = document.getElementById("empty-message");
  var todoCount = document.getElementById("todo-count");
  var syncMessage = document.getElementById("sync-message");

  if (!form || !input || !submitButton || !list || !emptyMessage || !todoCount || !syncMessage) {
    return;
  }

  var todos = [];
  var editingId = null;
  var isSubmitting = false;
  var localMode = false;
  var firebaseReady = false;

  render();
  syncMessage.textContent = "서버 연결 중...";
  subscribeTodos();

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (isSubmitting) return;

    var text = input.value.trim();
    if (!text) return;

    isSubmitting = true;
    submitButton.disabled = true;

    try {
      if (localMode || !firebaseReady) {
        upsertLocalTodo(text);
      } else if (editingId) {
        await update(ref(database, "todos/" + editingId), {
          text: text,
          updatedAt: Date.now()
        });
        editingId = null;
        submitButton.textContent = "추가";
      } else {
        var newTodoRef = push(todosRef);
        await set(newTodoRef, {
          text: text,
          addedAt: Date.now(),
          updatedAt: Date.now()
        });
      }

      form.reset();
      input.focus();
      setSyncMessage(localMode ? "로컬 모드로 저장되었습니다." : "서버에 저장되었습니다.");
    } catch (error) {
      console.error(error);
      localMode = true;
      upsertLocalTodo(text);
      setSyncMessage(getFriendlyError(error) + " 로컬 모드로 전환했습니다.", true);
    } finally {
      isSubmitting = false;
      submitButton.disabled = false;
    }
  });

  function subscribeTodos() {
    onValue(
      todosRef,
      function (snapshot) {
        firebaseReady = true;
        localMode = false;

        var raw = snapshot.val() || {};
        todos = Object.keys(raw)
          .map(function (id) {
            var item = raw[id] || {};
            return {
              id: id,
              text: item.text || "",
              addedAt: item.addedAt || 0
            };
          })
          .sort(function (a, b) {
            return a.addedAt - b.addedAt;
          });

        render();
        setSyncMessage("서버와 동기화되었습니다.");
      },
      function (error) {
        console.error(error);
        firebaseReady = false;
        localMode = true;
        setSyncMessage(getFriendlyError(error) + " 로컬 모드로 동작합니다.", true);
      }
    );
  }

  function upsertLocalTodo(text) {
    if (editingId) {
      var target = todos.find(function (todo) {
        return todo.id === editingId;
      });
      if (target) {
        target.text = text;
      }
      editingId = null;
      submitButton.textContent = "추가";
    } else {
      todos.push({
        id: createLocalId(),
        text: text,
        addedAt: Date.now()
      });
      todos.sort(function (a, b) {
        return (a.addedAt || 0) - (b.addedAt || 0);
      });
    }
    render();
  }

  function createLocalId() {
    return "local-" + String(Date.now()) + "-" + String(Math.floor(Math.random() * 1000000));
  }

  function setSyncMessage(message, isError) {
    syncMessage.textContent = message;
    if (isError) {
      syncMessage.classList.add("error");
    } else {
      syncMessage.classList.remove("error");
    }
  }

  function getFriendlyError(error) {
    if (!error) {
      return "Firebase 연결 중 오류가 발생했습니다.";
    }
    var code = String(error.code || "").toLowerCase();
    if (code.indexOf("permission") !== -1) {
      return "권한 오류: Realtime Database 보안 규칙을 확인해주세요.";
    }
    if (code.indexOf("network") !== -1 || code.indexOf("unavailable") !== -1) {
      return "네트워크 오류: 인터넷 연결을 확인해주세요.";
    }
    if (code.indexOf("not-found") !== -1) {
      return "데이터 경로를 찾을 수 없습니다.";
    }
    return "오류 코드: " + (error.code || "unknown");
  }

  function render() {
    list.innerHTML = "";

    if (todos.length === 0) {
      emptyMessage.style.display = "block";
      todoCount.textContent = "0개";
      return;
    }
    emptyMessage.style.display = "none";
    todoCount.textContent = String(todos.length) + "개";

    todos.forEach(function (todo) {
      var item = document.createElement("li");
      item.className = "todo-item";

      var text = document.createElement("p");
      text.className = "todo-text";
      text.textContent = todo.text;

      var actions = document.createElement("div");
      actions.className = "actions";

      var editButton = document.createElement("button");
      editButton.className = "btn-edit";
      editButton.type = "button";
      editButton.textContent = "수정";
      editButton.addEventListener("click", function () {
        editTodo(todo.id);
      });

      var deleteButton = document.createElement("button");
      deleteButton.className = "btn-delete";
      deleteButton.type = "button";
      deleteButton.textContent = "삭제";
      deleteButton.addEventListener("click", function () {
        deleteTodo(todo.id);
      });

      actions.append(editButton, deleteButton);
      item.append(text, actions);
      list.append(item);
    });
  }

  function editTodo(id) {
    var target = todos.find(function (todo) {
      return todo.id === id;
    });
    if (!target) return;

    editingId = id;
    input.value = target.text;
    input.focus();
    submitButton.textContent = "수정 완료";
  }

  async function deleteTodo(id) {
    var confirmed = confirm("이 할 일을 삭제하시겠습니까?");
    if (!confirmed) return;

    try {
      if (localMode || id.indexOf("local-") === 0 || !firebaseReady) {
        todos = todos.filter(function (todo) {
          return todo.id !== id;
        });
        render();
      } else {
        await remove(ref(database, "todos/" + id));
      }

      if (editingId === id) {
        editingId = null;
        form.reset();
        submitButton.textContent = "추가";
      }
      setSyncMessage(localMode ? "로컬 목록에서 삭제되었습니다." : "서버에서 삭제되었습니다.");
    } catch (error) {
      console.error(error);
      setSyncMessage(getFriendlyError(error), true);
    }
  }
})();
