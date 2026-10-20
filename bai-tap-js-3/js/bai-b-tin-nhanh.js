/* BÀI B — VIẾT CODE: Lọc tin và đăng tin nhanh (news.html)
   Viết code theo đặc tả.
   Không sửa news.html, không sửa css; chỉ viết JavaScript trong file này. */

// ---------- ĐÃ CHO SẴN (không sửa) ----------
// Chặn việc gửi form tìm kiếm khi nhấn Enter, để trang không bị tải lại.
document.querySelector("#searchbar form").addEventListener("submit", (e) => e.preventDefault());

// ---------- PHẦN BẠN VIẾT ----------
const oTimKiem = document.getElementById("o-tim-kiem");
const dsTin = document.getElementById("list");
const boDem = document.getElementById("bo-dem");
const khongThay = document.getElementById("khong-thay");
const oTieuDe = document.getElementById("tin-tieu-de");
const oNoiDung = document.getElementById("tin-noi-dung");
const nutDang = document.getElementById("nut-dang");
const baoLoi = document.getElementById("bao-loi");

// F1. Bộ đếm "Đang hiển thị x/y tin" trong #bo-dem.
function capNhatBoDem() {
	const tatCa = dsTin.querySelectorAll("li");
	let soHien = 0;
	for (const tin of tatCa) {
		if (!tin.classList.contains("an")) {
			soHien++;
		}
	}
	boDem.textContent = `Đang hiển thị ${soHien}/${tatCa.length} tin`;
}

// F2 + F3. Lọc tin khi gõ vào #o-tim-kiem (sự kiện keyup) và thông báo #khong-thay.
function khopTuKhoa(tin, tuKhoa) {
	const chu = tin.querySelector("h3").textContent + " " + tin.querySelector("p").textContent;
	return chu.toLowerCase().includes(tuKhoa.toLowerCase());
}

function locTin() {
	const tuKhoa = oTimKiem.value;
	let soKhop = 0;
	for (const tin of dsTin.querySelectorAll("li")) {
		if (khopTuKhoa(tin, tuKhoa)) {
			tin.classList.remove("an");
			soKhop++;
		} else {
			tin.classList.add("an");
		}
	}
	if (soKhop === 0) {
		// dung textContent de tu khoa co the HTML van hien nguyen van
		khongThay.textContent = `Không tìm thấy tin nào cho "${tuKhoa}"`;
		khongThay.classList.remove("an");
	} else {
		khongThay.classList.add("an");
	}
	capNhatBoDem();
}

oTimKiem.addEventListener("keyup", locTin);

// F4. Nút "Read more >>" / "Thu gọn <<" — MỘT trình lắng nghe đặt trên #list.
dsTin.addEventListener("click", (e) => {
	// chi xu ly khi bam dung nut .more
	if (!e.target.classList.contains("more")) {
		return;
	}
	const doanVan = e.target.parentNode.querySelector("p");
	doanVan.classList.toggle("day-du");
	if (doanVan.classList.contains("day-du")) {
		e.target.textContent = "Thu gọn <<";
	} else {
		e.target.textContent = "Read more >>";
	}
});

// F5. Nút #nut-dang: kiểm tra dữ liệu, tạo <li> mới, chèn vào đầu #list.
nutDang.addEventListener("click", () => {
	const tieuDe = oTieuDe.value;
	const noiDung = oNoiDung.value;
	if (tieuDe === "" || noiDung === "") {
		baoLoi.textContent = "Vui lòng nhập đủ tiêu đề và nội dung.";
		return;
	}

	const tin = document.createElement("li");
	const ngay = document.createElement("span");
	const h3 = document.createElement("h3");
	const p = document.createElement("p");
	const nut = document.createElement("button");

	ngay.className = "time";
	ngay.textContent = homNay();
	h3.textContent = tieuDe;
	p.textContent = noiDung;
	nut.type = "button";
	nut.className = "more";
	nut.textContent = "Read more >>";

	tin.append(ngay, h3, p, nut);
	dsTin.prepend(tin);

	oTieuDe.value = "";
	oNoiDung.value = "";
	baoLoi.textContent = "";

	// loc lai de tin moi cung theo tu khoa dang go, dong thoi cap nhat bo dem
	locTin();
});

capNhatBoDem();
