console.log("script 실행됨!");

let editMode = false;

import { db, auth } from "./firebase.js";

import {
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  setPersistence,
  inMemoryPersistence
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  collection,
  getDocs,
  addDoc,
  deleteDoc,
  updateDoc,
  doc,
  orderBy,
  query
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// =========================
// 학교 일정 저장
// =========================

const schedules = {};
let allEvents = [];
let selectedKey = null;
let selectedEventId = null;

let currentYear = 2027;
let currentMonth = 2; // 3월 (0=1월)

const calendar = document.getElementById("calendar");

const passwordPopup = document.getElementById("passwordPopup");
const schedulePopup = document.getElementById("schedulePopup");
const viewPopup = document.getElementById("viewPopup");

let isAdmin = false;

// 관리자만 볼 수 있는 요소 설정
function setAdminOnly(element) {
    if (!element) return;

    element.classList.add("admin-only");
    element.hidden = !isAdmin;
}

// Firebase 로그인 상태에 따라 화면 변경
function updateAdminUI(user) {
    isAdmin = !!user;
    console.log("관리자 로그인 상태:", isAdmin);
    console.log("등록 버튼 요소:", document.getElementById("noticeUploadBtn"));

    setAdminOnly(document.getElementById("addScheduleBtn"));
    setAdminOnly(document.getElementById("editBtn"));
    setAdminOnly(document.getElementById("deleteBtn"));
    const noticeButton = document.getElementById("noticeUploadBtn");

if (noticeButton) {
    noticeButton.hidden = !isAdmin;
}


    const status = document.getElementById("adminStatus");
    const loginBtn = document.getElementById("adminLoginBtn");
    const logoutBtn = document.getElementById("adminLogoutBtn");

    if (status) {
        status.textContent = isAdmin ? "관리자 로그인 상태" : "일반 방문자";
    }

    if (loginBtn) loginBtn.hidden = isAdmin;
    if (logoutBtn) logoutBtn.hidden = !isAdmin;
    if (isAdmin && passwordPopup) {
    passwordPopup.style.display = "none";
}
renderNotice();
}

// 로그인 상태 확인
onAuthStateChanged(auth, updateAdminUI);

// =========================
// 달력 그리기
// =========================


function drawCalendar() {
    calendar.innerHTML = "";

    document.getElementById("monthTitle").innerText =
        `${currentYear}년 ${currentMonth + 1}월`;

    const firstDay =
        new Date(currentYear, currentMonth, 1).getDay();

    const lastDay =
        new Date(currentYear, currentMonth + 1, 0).getDate();

    for (let i = 0; i < firstDay; i++) {
        const empty = document.createElement("div");
        empty.className = "empty";
        calendar.appendChild(empty);
    }

    for (let i = 1; i <= lastDay; i++) {
        const day = document.createElement("div");
        day.className = "day";

        const key =
            `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}-${String(i).padStart(2, "0")}`;

        const dateNumber = document.createElement("strong");
        dateNumber.textContent = i;
        day.appendChild(dateNumber);

        const dayEvents = schedules[key] || [];

        // PC에서는 기존처럼 모두 표시
        // 모바일에서는 CSS로 2개까지만 보이게 처리
        dayEvents.forEach((event, index) => {
            const eventName = document.createElement("div");
            eventName.className = "event-name";
            eventName.textContent = event.type || "기타";
            eventName.dataset.type = event.type || "기타";

            if (index >= 2) {
                eventName.classList.add("extra-event");
            }

            day.appendChild(eventName);
        });

        // 모바일에서 숨겨지는 일정 개수 표시
        if (dayEvents.length > 2) {
            const more = document.createElement("div");
            more.className = "event-more";
            more.textContent = `+${dayEvents.length - 2}`;
            day.appendChild(more);
        }

        day.onclick = () => openSchedule(i);

        calendar.appendChild(day);
    }
}



// =========================
// Firebase 일정 불러오기
// =========================

// =========================
// Firebase 일정 불러오기
// =========================

async function loadEvents() {
    console.log("Firebase 불러오기 시작");

    try {
        const snapshot = await getDocs(collection(db, "events"));

        // 기존 화면 데이터를 비우고 Firebase에서 다시 구성
        Object.keys(schedules).forEach(key => delete schedules[key]);
        allEvents = [];

        snapshot.forEach(documentSnapshot => {
            const data = documentSnapshot.data();

            const event = {
                id: documentSnapshot.id,
                title: data.title || "",
                content: data.description || "",
                type: data.type || "기타",
                place: data.place || "",
                startDate: data.startDate,
                endDate: data.endDate || data.startDate
            };

            allEvents.push(event);

            const start = new Date(event.startDate + "T12:00:00");
            const end = new Date(event.endDate + "T12:00:00");

            for (
                let d = new Date(start);
                d <= end;
                d.setDate(d.getDate() + 1)
            ) {
                const key =
                    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

                if (!schedules[key]) {
                    schedules[key] = [];
                }

                schedules[key].push(event);
            }
        });

        drawCalendar();
        renderScheduleCards();

        console.log("일정 불러오기 완료:", allEvents.length);

    } catch (error) {
        console.error("Firebase 오류:", error);
        alert("일정을 불러오지 못했어요. 인터넷 연결을 확인해주세요.");
    }
}

 // =========================
// 오늘의 일정 · 최근 일정 카드
// =========================

function renderScheduleCards() {
    const todayBox = document.getElementById("todaySchedules");
    const recentBox = document.getElementById("recentSchedules");

    if (!todayBox || !recentBox) return;

    const now = new Date();
    const todayKey =
        `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    // 날짜별 배열에 들어 있는 일정을 하나씩 모으기
    const uniqueEvents = new Map();

    Object.values(schedules).flat().forEach(event => {
        const id = event.id || `${event.title}-${event.startDate}`;

        if (!uniqueEvents.has(id)) {
            uniqueEvents.set(id, event);
        }
    });

    const events = [...uniqueEvents.values()];

    const todayEvents = events.filter(event =>
        event.startDate <= todayKey &&
        event.endDate >= todayKey
    );

    const upcomingEvents = events
        .filter(event => event.endDate >= todayKey)
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
        .slice(0, 5);

    function formatDate(event) {
        const start = event.startDate || "";
        const end = event.endDate || start;

        if (start === end) {
            return start.replaceAll("-", ".");
        }

        return `${start.replaceAll("-", ".")} ~ ${end.replaceAll("-", ".")}`;
    }

    function drawCards(box, list, emptyMessage) {
        box.replaceChildren();

        if (list.length === 0) {
            const p = document.createElement("p");
            p.className = "empty-schedule";
            p.textContent = emptyMessage;
            box.appendChild(p);
            return;
        }

        list.forEach(event => {
            const card = document.createElement("button");
            card.type = "button";
            card.className = "schedule-card";

            const icon = document.createElement("span");
            icon.className = "schedule-card-icon";
            icon.textContent = "▦";

            const info = document.createElement("span");
            info.className = "schedule-card-info";

            const title = document.createElement("span");
            title.className = "schedule-card-title";
            title.textContent = event.title || "제목 없는 일정";

            const date = document.createElement("span");
            date.className = "schedule-card-date";
            date.textContent = formatDate(event);

            const arrow = document.createElement("span");
            arrow.className = "schedule-card-arrow";
            arrow.textContent = "›";

            info.append(title, date);
            card.append(icon, info, arrow);

            card.addEventListener("click", () => {
    currentPopupEvents = [event];
    currentEventIndex = 0;
    currentPopupDate = event.startDate;
    selectedKey = event.startDate;
    selectedEventId = event.id;

    document.getElementById("viewDate").textContent =
        formatDate(event);

    showPopupEvent();

    viewPopup.style.display = "flex";
});

            box.appendChild(card);
        });
    }

    drawCards(todayBox, todayEvents, "오늘 등록된 일정이 없어요.");
    drawCards(recentBox, upcomingEvents, "예정된 일정이 없어요.");
}


loadEvents();

// =========================
// 일정 보기
// =========================
let currentPopupEvents = [];
let currentEventIndex = 0;
let currentPopupDate = "";

function showPopupEvent() {
    const event = currentPopupEvents[currentEventIndex];

    if (!event) {
        document.getElementById("viewTitle").textContent = "학교 일정";
        document.getElementById("viewPlace").textContent = "";
        document.getElementById("viewType").textContent = "";
        document.getElementById("viewContent").textContent = "등록된 일정이 없습니다.";
        document.getElementById("eventCount").textContent = "0 / 0";
        document.getElementById("prevEvent").style.display = "none";
        document.getElementById("nextEvent").style.display = "none";
        return;
    }

    document.getElementById("viewTitle").textContent =
        event.title || "제목 없는 일정";

    document.getElementById("viewPlace").textContent =
        event.place || "장소 미정";

    document.getElementById("viewType").textContent =
        event.type || "기타";

    document.getElementById("viewContent").textContent =
        event.content || "설명 없음";

    document.getElementById("eventCount").textContent =
        `${currentEventIndex + 1} / ${currentPopupEvents.length}`;

    const showArrows = currentPopupEvents.length > 1;

    document.getElementById("prevEvent").style.display =
        showArrows ? "" : "none";

    document.getElementById("nextEvent").style.display =
        showArrows ? "" : "none";
}

function openSchedule(day) {
    const key = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

    selectedKey = key;
    currentPopupDate = key;
    currentPopupEvents = schedules[key] || [];
    currentEventIndex = 0;

    document.getElementById("viewDate").textContent =
        `${currentYear}년 ${currentMonth + 1}월 ${day}일`;

    showPopupEvent();

    viewPopup.style.display = "flex";
}

document.getElementById("prevEvent").onclick = () => {
    if (currentEventIndex > 0) {
        currentEventIndex--;
        showPopupEvent();
    }
};

document.getElementById("nextEvent").onclick = () => {
    if (currentEventIndex < currentPopupEvents.length - 1) {
        currentEventIndex++;
        showPopupEvent();
    }
};
// =========================
// 학생회 인증
// =========================

// =========================
// 관리자 메뉴
// =========================

const menuToggle = document.getElementById("menuToggle");
const adminMenuPanel = document.getElementById("adminMenuPanel");

menuToggle?.addEventListener("click", () => {
    adminMenuPanel?.classList.toggle("open");
});

document.getElementById("adminLoginBtn")?.addEventListener("click", () => {
    adminMenuPanel?.classList.remove("open");
    passwordPopup.style.display = "flex";
});

document.getElementById("adminLogoutBtn")?.addEventListener("click", async () => {
    try {
        await signOut(auth);
        adminMenuPanel?.classList.remove("open");
        alert("로그아웃되었습니다.");
    } catch (error) {
        console.error("로그아웃 오류:", error);
        alert("로그아웃에 실패했어요.");
    }
});

// =========================
// 관리자 로그인
// =========================

document.getElementById("addScheduleBtn").onclick = () => {
    if (!isAdmin) return;

    schedulePopup.style.display = "flex";
};

document.getElementById("closePassword").onclick = () => {
    passwordPopup.style.display = "none";
    document.getElementById("passwordInput").value = "";
};

document.getElementById("checkPassword").onclick = async () => {
    const email = prompt("관리자 이메일을 입력하세요.");
    const password = prompt("관리자 비밀번호를 입력하세요.");

    if (!email || !password) {
        alert("이메일과 비밀번호를 입력해주세요.");
        return;
    }

    try {
    await setPersistence(auth, inMemoryPersistence);

    await signInWithEmailAndPassword(auth, email, password);

    passwordPopup.style.display = "none";
    document.getElementById("passwordInput").value = "";

    alert("관리자 로그인 성공!");
    } catch (error) {
        console.error("로그인 오류:", error);
        alert("로그인에 실패했어요. 이메일과 비밀번호를 확인해주세요.");
    }
};

// =========================
// 팝업 닫기ontent
// =========================

document.getElementById("closeSchedule").onclick = () => {

    schedulePopup.style.display = "none";

};



document.getElementById("closeView").onclick = () => {

    viewPopup.style.display = "none";

};



// =========================
// 일정 등록
// =========================



    document.getElementById("saveSchedule").onclick = async () => {
    const title = document.getElementById("titleInput").value.trim();
    const startDate = document.getElementById("startDateInput").value;
    const endDate = document.getElementById("endDateInput").value;
    const content = document.getElementById("contentInput").value.trim();
    const type = document.getElementById("typeInput").value;
    const place = document.getElementById("placeInput").value.trim();

    if (!title || !startDate || !endDate) {
        alert("제목과 시작 날짜, 종료 날짜를 입력해주세요.");
        return;
    }

    if (endDate < startDate) {
        alert("종료 날짜는 시작 날짜보다 빠를 수 없어요.");
        return;
    }

    const wasEdit = editMode;

    try {
        if (editMode) {
            if (!selectedEventId) {
                alert("수정할 일정을 찾을 수 없어요. 다시 선택해주세요.");
                return;
            }

            await updateDoc(doc(db, "events", selectedEventId), {
                title,
                startDate,
                endDate,
                description: content,
                place,
                type
            });
        } else {
            await addDoc(collection(db, "events"), {
                title,
                startDate,
                endDate,
                description: content,
                place,
                type
            });
        }

        editMode = false;
        selectedEventId = null;

        await loadEvents();

        document.getElementById("titleInput").value = "";
        document.getElementById("startDateInput").value = "";
        document.getElementById("endDateInput").value = "";
        document.getElementById("placeInput").value = "";
        document.getElementById("contentInput").value = "";
        document.getElementById("imageInput").value = "";
        document.getElementById("typeInput").selectedIndex = 0;

        schedulePopup.style.display = "none";

        alert(wasEdit ? "일정이 수정되었습니다!" : "일정이 등록되었습니다!");

    } catch (error) {
        console.error("일정 저장 오류:", error);
        alert("일정 저장에 실패했어요. 다시 확인해주세요.");
    }
};


document.getElementById("prevMonth").onclick = () => {

    if(currentYear === 2027 && currentMonth === 2) return;

    currentMonth--;

    if(currentMonth < 0){
        currentMonth = 11;
        currentYear--;
    }

    drawCalendar();
};

document.getElementById("nextMonth").onclick = () => {

    if(currentYear === 2028 && currentMonth === 1) return;

    currentMonth++;

    if(currentMonth > 11){
        currentMonth = 0;
        currentYear++;
    }

    drawCalendar();
};
document.getElementById("editBtn").onclick = () => {
    if (!isAdmin) {
    alert("관리자만 이용할 수 있어요.");
    return;
}
    const event = currentPopupEvents[currentEventIndex];

    if (!event || !event.id) {
        alert("수정할 일정을 찾을 수 없어요.");
        return;
    }

    selectedEventId = event.id;

    document.getElementById("titleInput").value = event.title || "";
    document.getElementById("startDateInput").value = event.startDate || "";
    document.getElementById("endDateInput").value = event.endDate || "";
    document.getElementById("placeInput").value = event.place || "";
    document.getElementById("contentInput").value = event.content || "";
    document.getElementById("typeInput").value = event.type || "";

    editMode = true;

    viewPopup.style.display = "none";
    schedulePopup.style.display = "flex";
};

    document.getElementById("deleteBtn").onclick = async () => {
    if (!isAdmin) {
        alert("관리자만 이용할 수 있어요.");
        return;
    }

    const event = currentPopupEvents[currentEventIndex];

    if (!event || !event.id) {
        alert("삭제할 일정을 찾을 수 없어요.");
        return;
    }

    if (!confirm("이 일정만 삭제하시겠습니까?")) {
        return;
    }

    try {
        await deleteDoc(doc(db, "events", event.id));

        selectedEventId = null;
        currentEventIndex = 0;

        await loadEvents();

        viewPopup.style.display = "none";

        alert("일정이 삭제되었습니다.");

    } catch (error) {
        console.error("일정 삭제 오류:", error);
        alert("일정 삭제에 실패했어요. 다시 확인해주세요.");
    }
};
window.onload = () => {
    drawCalendar();
};
 // =========================
// 일정 검색
// =========================

const searchInput = document.getElementById("searchInput");
const searchBtn = document.getElementById("searchBtn");

function searchSchedules() {
    const keyword = searchInput.value.trim().toLowerCase();

    if (!keyword) {
        alert("검색할 내용을 입력해주세요.");
        return;
    }

    const uniqueEvents = new Map();

    allEvents.forEach(event => {
    const id = event.id || `${event.title}-${event.startDate}`;

    if (!uniqueEvents.has(id)) {
        uniqueEvents.set(id, event);
    }
});

    const results = [...uniqueEvents.values()].filter(event =>
        (event.title || "").toLowerCase().includes(keyword) ||
        (event.place || "").toLowerCase().includes(keyword) ||
        (event.content || "").toLowerCase().includes(keyword) ||
        (event.type || "").toLowerCase().includes(keyword)
    );

    if (results.length === 0) {
        alert("검색 결과가 없어요.");
        return;
    }

    const message = results.map((event, index) =>
        `${index + 1}. ${event.title}\n` +
        `날짜: ${event.startDate}${event.endDate !== event.startDate ? " ~ " + event.endDate : ""}\n` +
        `장소: ${event.place || "미정"}`
    ).join("\n\n");

    alert(`검색 결과 ${results.length}개\n\n${message}`);
}

searchBtn.addEventListener("click", searchSchedules);

searchInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        searchSchedules();
    }
});
// =========================
// 오늘의 급식 불러오기
// =========================

const MEAL_API_KEY = "5c03c528eb744c85a24a2aaf2619ead8";
const MEAL_OFFICE_CODE = "G10";
const MEAL_SCHOOL_CODE = "7441022";


async function loadMeal() {
    const mealMenu = document.getElementById("mealMenu");
    const mealInfo = document.getElementById("mealInfo");

    if (!mealMenu || !mealInfo) return;

    // 처음에는 메뉴 박스를 숨김
    mealMenu.replaceChildren();
    mealMenu.hidden = true;
    mealInfo.textContent = "";

    const today = new Date();
    const date = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, "0"),
        String(today.getDate()).padStart(2, "0")
    ].join("");

    const params = new URLSearchParams({
        KEY: MEAL_API_KEY,
        Type: "json",
        pIndex: "1",
        pSize: "10",
        ATPT_OFCDC_SC_CODE: MEAL_OFFICE_CODE,
        SD_SCHUL_CODE: MEAL_SCHOOL_CODE,
        MLSV_YMD: date
    });

    try {
        const response = await fetch(
            `https://open.neis.go.kr/hub/mealServiceDietInfo?${params}`
        );

        if (!response.ok) {
            throw new Error(`요청 오류: ${response.status}`);
        }

        const data = await response.json();
        const rows = data.mealServiceDietInfo?.[1]?.row;

        // 급식 정보가 없는 날에는 아무것도 표시하지 않음
        if (!rows || rows.length === 0) {
            return;
        }

        rows.forEach(row => {
            const item = document.createElement("p");
            item.className = "meal-item";

            item.textContent = row.DDISH_NM
                .replace(/<br\s*\/?>/gi, "\n")
                .replace(/\([^)]*\)/g, "")
                .split("\n")
                .map(menu => menu.trim())
                .filter(menu => menu.length > 0)
                .map(menu => "• " + menu)
                .join("\n");

            mealMenu.appendChild(item);
        });

        // 급식이 있을 때만 메뉴 박스 표시
        mealMenu.hidden = false;
        mealInfo.textContent =
            `${today.getMonth() + 1}월 ${today.getDate()}일 급식`;

    } catch (error) {
        console.error("급식 불러오기 오류:", error);

        // 오류가 발생해도 빈 안내 문구는 표시하지 않음
        mealMenu.replaceChildren();
        mealMenu.hidden = true;
        mealInfo.textContent = "";
    }
}

loadMeal();


// =========================
// 가정통신문 게시판
// =========================

let notices = [];
let currentNoticeIndex = 0;
let editingNoticeId = null;
let currentNoticeImage = "";

// =========================
// 사진 확대창
// =========================

const noticeZoom = document.createElement("div");
noticeZoom.className = "notice-zoom-overlay";
noticeZoom.setAttribute("role", "dialog");
noticeZoom.setAttribute("aria-modal", "true");
noticeZoom.setAttribute("aria-label", "가정통신문 사진 확대");

const noticeZoomImage = document.createElement("img");
noticeZoomImage.className = "notice-zoom-image";

const noticeZoomClose = document.createElement("button");
noticeZoomClose.className = "notice-zoom-close";
noticeZoomClose.type = "button";
noticeZoomClose.textContent = "×";
noticeZoomClose.setAttribute("aria-label", "닫기");

noticeZoom.append(noticeZoomClose, noticeZoomImage);
document.body.appendChild(noticeZoom);

function openNoticeZoom(src, alt) {
    noticeZoomImage.src = src;
    noticeZoomImage.alt = alt;
    noticeZoom.classList.add("open");
}

function closeNoticeZoom() {
    noticeZoom.classList.remove("open");
    noticeZoomImage.src = "";
}

noticeZoom.addEventListener("click", closeNoticeZoom);

noticeZoomImage.addEventListener("click", event => {
    event.stopPropagation();
});

noticeZoomClose.addEventListener("click", closeNoticeZoom);

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeNoticeZoom();
    }
});

// =========================
// Firebase에서 가정통신문 불러오기
// =========================

async function loadNotices() {
    const imageArea = document.getElementById("noticeImageArea");

    if (imageArea) {
        imageArea.textContent = "가정통신문을 불러오는 중이에요.";
    }

    try {
        const noticeQuery = query(
            collection(db, "notices"),
            orderBy("createdAt", "asc")
        );

        const snapshot = await getDocs(noticeQuery);

        notices = [];

        snapshot.forEach(documentSnapshot => {
            const data = documentSnapshot.data();

            notices.push({
    id: documentSnapshot.id,
    title: data.title || "가정통신문",
    image: data.image || "",
    startDate: data.startDate || "",
    endDate: data.endDate || ""
});
        });

        currentNoticeIndex = Math.max(0, notices.length - 1);

        renderNotice();

    } catch (error) {
        console.error("가정통신문 불러오기 오류:", error);

        if (imageArea) {
            imageArea.textContent =
                "가정통신문을 불러오지 못했어요.";
        }
    }
}

// =========================
// 가정통신문 화면 표시
// =========================

function renderNotice() {
    const imageArea = document.getElementById("noticeImageArea");
    const titleElement = document.getElementById("noticeTitle");
    const pageElement = document.getElementById("noticePage");

    if (!imageArea || !titleElement || !pageElement) return;

    imageArea.replaceChildren();

    if (notices.length === 0) {
        imageArea.textContent = "등록된 가정통신문이 없어요.";
        titleElement.textContent = "";
        pageElement.textContent = "0 / 0";
        return;
    }

    const notice = notices[currentNoticeIndex];

    const image = document.createElement("img");
    image.src = notice.image;
    image.alt = notice.title;
    image.tabIndex = 0;
    image.setAttribute("role", "button");
    image.setAttribute("aria-label", "사진 확대해서 보기");

    image.addEventListener("click", () => {
        openNoticeZoom(notice.image, notice.title);
    });

    image.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openNoticeZoom(notice.image, notice.title);
        }
    });

    imageArea.appendChild(image);

titleElement.textContent = notice.title;
pageElement.textContent =
    `${currentNoticeIndex + 1} / ${notices.length}`;

// 관리자 전용 수정·삭제 버튼
let noticeAdminActions = document.getElementById("noticeAdminActions");

if (!noticeAdminActions) {
    noticeAdminActions = document.createElement("div");
    noticeAdminActions.id = "noticeAdminActions";
    imageArea.parentElement.appendChild(noticeAdminActions);
}

noticeAdminActions.replaceChildren();
noticeAdminActions.hidden = !isAdmin;

if (isAdmin) {
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.textContent = "수정";

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.textContent = "삭제";

    noticeAdminActions.append(editButton, deleteButton);

    editButton.addEventListener("click", () => {
        editNotice(notice.id);
    });

    deleteButton.addEventListener("click", () => {
        deleteNotice(notice.id);
    });
}
}

// =========================
// 이전 / 다음 버튼
// =========================

document.getElementById("prevNotice")?.addEventListener("click", () => {
    if (notices.length === 0) return;

    currentNoticeIndex =
        (currentNoticeIndex - 1 + notices.length) % notices.length;

    renderNotice();
});

document.getElementById("nextNotice")?.addEventListener("click", () => {
    if (notices.length === 0) return;

    currentNoticeIndex =
        (currentNoticeIndex + 1) % notices.length;

    renderNotice();
});


// =========================
// 가정통신문 수정
// =========================

function editNotice(noticeId) {
    if (!isAdmin || !auth.currentUser) {
        alert("관리자 로그인이 필요해요.");
        return;
    }

    const notice = notices.find(item => item.id === noticeId);

    if (!notice) {
        alert("수정할 가정통신문을 찾을 수 없어요.");
        return;
    }

    editingNoticeId = noticeId;
    currentNoticeImage = notice.image || "";

    const form = document.getElementById("noticeUploadForm");

    const inputs = form.querySelectorAll("input");

    const titleInput = inputs[0];
    const startDateInput = inputs[1];
    const endDateInput = inputs[2];
    const fileInput = inputs[3];

    titleInput.value = notice.title;
    startDateInput.value = notice.startDate;
    endDateInput.value = notice.endDate;

    fileInput.value = "";

    const saveButton = form.querySelector("button");

    saveButton.textContent = "수정 완료";

    form.hidden = false;

    document.getElementById("noticeUploadBtn").textContent =
        "가정통신문 수정 중";

    form.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}

// =========================
// 가정통신문 삭제
// =========================

async function deleteNotice(noticeId) {
    if (!isAdmin || !auth.currentUser) {
    alert("관리자 로그인이 필요해요.");
    return;
}
    const notice = notices.find(item => item.id === noticeId);

    if (!notice) {
        alert("삭제할 가정통신문을 찾을 수 없어요.");
        return;
    }

    const confirmed = confirm(
        `"${notice.title}" 가정통신문을 삭제하시겠습니까?\n삭제하면 복구할 수 없어요.`
    );

    if (!confirmed) return;

    try {
        await deleteDoc(doc(db, "notices", noticeId));

        await loadNotices();

        alert("가정통신문이 삭제되었습니다!");

    } catch (error) {
        console.error("가정통신문 삭제 오류:", error);
        alert("삭제에 실패했어요.");
    }
}

// =========================
// 사진 등록 버튼
// =========================

function createNoticeUploadButton() {
    const section = document.querySelector(".notice-section");

    if (!section || document.getElementById("noticeUploadBtn")) return;

    const WORKER_URL =
        "https://royal-sound-fb04.beomseo07.workers.dev/";

    const button = document.createElement("button");
    button.id = "noticeUploadBtn";
    button.type = "button";
    button.textContent = "＋ 가정통신문 등록";

    button.hidden = !isAdmin;

    const form = document.createElement("div");
    form.id = "noticeUploadForm";
    form.hidden = true;

    // 제목 입력
    const titleInput = document.createElement("input");
    titleInput.type = "text";
    titleInput.placeholder = "가정통신문 제목";
    titleInput.maxLength = 100;

    // 게시 시작일
const startDateInput = document.createElement("input");
startDateInput.type = "date";

// 게시 종료일
const endDateInput = document.createElement("input");
endDateInput.type = "date";

    // 사진 파일 선택
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/jpeg,image/png,image/webp";

    // 등록 버튼
    const saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.textContent = "등록";

    // 취소 버튼
    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.textContent = "취소";

    button.addEventListener("click", () => {
    if (!isAdmin) return;

    // 수정 중이면 등록 모드로 전환하지 않음
    if (editingNoticeId) return;

    if (form.hidden) {
        titleInput.value = "";
        startDateInput.value = "";
        endDateInput.value = "";
        fileInput.value = "";
        currentNoticeImage = "";
        saveButton.textContent = "등록";
    }

    form.hidden = !form.hidden;
});

    cancelButton.addEventListener("click", () => {
    form.hidden = true;

    editingNoticeId = null;
    currentNoticeImage = "";

    titleInput.value = "";
    fileInput.value = "";
    startDateInput.value = "";
    endDateInput.value = "";

    saveButton.textContent = "등록";
    button.textContent = "＋ 가정통신문 등록";
});

    
saveButton.addEventListener("click", async () => {
    const user = auth.currentUser;

    if (!user || !isAdmin) {
        alert("관리자 로그인이 필요해요.");
        return;
    }

    const title = titleInput.value.trim();
    const file = fileInput.files[0];
    const startDate = startDateInput.value;
    const endDate = endDateInput.value;

    if (!title || !startDate || !endDate) {
        alert("제목과 게시 시작일, 종료일을 입력해주세요.");
        return;
    }

    if (!editingNoticeId && !file) {
        alert("사진을 선택해주세요.");
        return;
    }

    if (endDate < startDate) {
        alert("게시 종료일은 시작일보다 빠를 수 없어요.");
        return;
    }

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (file && !allowedTypes.includes(file.type)) {
        alert("JPG, PNG, WEBP 사진만 등록할 수 있어요.");
        return;
    }

    if (file && file.size > 4 * 1024 * 1024) {
        alert("사진은 4MB 이하로 선택해주세요.");
        return;
    }

    saveButton.disabled = true;
    saveButton.textContent = "저장 중...";

    try {
        let imageUrl = currentNoticeImage;

        // 새 사진을 선택한 경우에만 업로드
        if (file) {
            saveButton.textContent = "사진 업로드 중...";

            const idToken = await user.getIdToken();

            const imageData = await new Promise((resolve, reject) => {
                const reader = new FileReader();

                reader.onload = () => {
                    resolve(reader.result.split(",")[1]);
                };

                reader.onerror = () => {
                    reject(new Error("사진을 읽지 못했어요."));
                };

                reader.readAsDataURL(file);
            });

            const uploadResponse = await fetch(WORKER_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    idToken: idToken,
                    image: imageData,
                    mimeType: file.type
                })
            });

            const uploadResult = await uploadResponse.json();

            if (!uploadResponse.ok || !uploadResult.success) {
                throw new Error(
                    uploadResult.error || "사진 업로드에 실패했어요."
                );
            }

            imageUrl = uploadResult.imageUrl;
        }

        saveButton.textContent = "게시판 저장 중...";

        const noticeData = {
            title: title,
            image: imageUrl,
            startDate: startDate,
            endDate: endDate
        };

        if (editingNoticeId) {
            await updateDoc(
                doc(db, "notices", editingNoticeId),
                noticeData
            );
        } else {
            await addDoc(collection(db, "notices"), {
                ...noticeData,
                createdAt: Date.now()
            });
        }

        const wasEdit = !!editingNoticeId;

        editingNoticeId = null;
        currentNoticeImage = "";

        titleInput.value = "";
        fileInput.value = "";
        startDateInput.value = "";
        endDateInput.value = "";

        form.hidden = true;
        button.textContent = "＋ 가정통신문 등록";

        await loadNotices();

        alert(
            wasEdit
                ? "가정통신문이 수정되었습니다!"
                : "가정통신문이 등록되었습니다!"
        );

    } catch (error) {
        console.error("가정통신문 저장 오류:", error);

        alert(
            "저장에 실패했어요.\n" +
            (error.message || "잠시 후 다시 시도해주세요.")
        );

    } finally {
        saveButton.disabled = false;
        saveButton.textContent = editingNoticeId ? "수정 완료" : "등록";
    }
});

    form.append(
        titleInput,
        startDateInput,
        endDateInput,
        fileInput,
        saveButton,
        cancelButton
    );

    section.append(button, form);
}

// =========================
// 처음 실행
// =========================

createNoticeUploadButton();
renderNotice();
loadNotices();