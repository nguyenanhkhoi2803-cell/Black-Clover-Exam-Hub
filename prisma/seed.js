import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';

const prisma = new PrismaClient();
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(rootDir, 'server', 'sample-materials');
const uploadDir = path.resolve(process.env.UPLOAD_DIR || path.join(rootDir, 'storage', 'uploads'));
fs.mkdirSync(uploadDir, { recursive: true });

async function main() {
  if (process.env.SEED_DEMO === 'false') {
    console.log('SEED_DEMO=false — bỏ qua tài khoản và dữ liệu demo.');
    return;
  }
  const accounts = [
    { name: 'Đại diện Quản trị', email: 'admin@blackclover.local', role: 'ADMIN', password: process.env.SEED_ADMIN_PASSWORD || 'Demo@123456' },
    { name: 'Giáo viên Demo', email: 'teacher@blackclover.local', role: 'TEACHER', password: process.env.SEED_TEACHER_PASSWORD || 'Demo@123456' },
    { name: 'Học sinh Demo', email: 'student@blackclover.local', role: 'STUDENT', password: process.env.SEED_STUDENT_PASSWORD || 'Demo@123456' },
  ];
  const users = {};
  for (const account of accounts) {
    const passwordHash = await bcrypt.hash(account.password, 12);
    users[account.role] = await prisma.user.upsert({
      where: { email: account.email },
      update: { name: account.name, role: account.role },
      create: { name: account.name, email: account.email, role: account.role, passwordHash },
    });
  }
  const teacher = users.TEACHER;

  const sampleExams = [
    {
      slug: 'tin-ai-network', title: 'Ôn tập Tin học 12 — AI và mạng máy tính', subject: 'Tin học', grade: 12, topic: 'AI, thiết bị mạng, giao thức mạng', difficulty: 'EASY', durationMin: 20,
      questions: [
        { type: 'SINGLE', prompt: 'Trong giáo dục, ứng dụng nào thể hiện rõ việc AI hỗ trợ cá nhân hóa hoạt động học tập?', options: [{ id: 'A', text: 'Hệ thống quản lí học tập lưu trữ điểm và thời khóa biểu theo mẫu chung.' }, { id: 'B', text: 'Hệ thống gia sư thông minh phân tích kết quả để gợi ý nội dung phù hợp từng học sinh.' }, { id: 'C', text: 'Phần mềm trình chiếu bài giảng theo một kịch bản cố định cho cả lớp.' }, { id: 'D', text: 'Thư viện số cung cấp cùng một danh mục tài liệu cho mọi người học.' }], correctAnswer: 'B', explanation: 'Hệ thống phân tích kết quả riêng của học sinh để đề xuất nội dung phù hợp.', points: 1 },
        { type: 'SINGLE', prompt: 'Rủi ro nào cần lưu ý khi sử dụng công cụ AI tạo sinh để tìm kiếm hoặc tổng hợp thông tin?', options: [{ id: 'A', text: 'AI có thể tạo thông tin sai lệch nhưng diễn đạt tự tin, hợp lí.' }, { id: 'B', text: 'AI chỉ xử lí được dữ liệu văn bản.' }, { id: 'C', text: 'AI luôn yêu cầu mật khẩu trước khi trả lời.' }, { id: 'D', text: 'AI không thể tạo ra nội dung mới.' }], correctAnswer: 'A', explanation: 'Đây là hiện tượng “ảo giác AI”; cần kiểm chứng bằng nguồn đáng tin cậy.', points: 1 },
        { type: 'SINGLE', prompt: 'Thiết bị nào thực hiện điều chế và giải điều chế tín hiệu để truyền dữ liệu qua đường truyền của nhà cung cấp Internet?', options: [{ id: 'A', text: 'Switch' }, { id: 'B', text: 'WAP' }, { id: 'C', text: 'Modem' }, { id: 'D', text: 'Router' }], correctAnswer: 'C', explanation: 'Modem điều chế và giải điều chế tín hiệu.', points: 1 },
        { type: 'SINGLE', prompt: 'Địa chỉ IPv4 dạng thập phân có dấu chấm gồm bao nhiêu byte và mỗi byte có giá trị trong khoảng nào?', options: [{ id: 'A', text: '4 byte, từ 0 đến 255' }, { id: 'B', text: '4 byte, từ 1 đến 256' }, { id: 'C', text: '6 byte, từ 0 đến 255' }, { id: 'D', text: '8 byte, từ 0 đến 255' }], correctAnswer: 'A', explanation: 'IPv4 có 32 bit chia thành 4 nhóm 8 bit.', points: 1 },
      ],
    },
    {
      slug: 'history-august-revolution', title: 'Lịch sử 12 — Cách mạng tháng Tám năm 1945', subject: 'Lịch sử', grade: 12, topic: 'Cách mạng tháng Tám', difficulty: 'MEDIUM', durationMin: 25,
      questions: [
        { type: 'SINGLE', prompt: 'Trong Tổng khởi nghĩa tháng Tám năm 1945, những tỉnh giành chính quyền ở tỉnh lị sớm nhất trong cả nước là những tỉnh nào?', options: [{ id: 'A', text: 'Bắc Giang, Hải Dương, Thanh Hóa, Quảng Nam.' }, { id: 'B', text: 'Bắc Giang, Hải Hưng, Hà Tĩnh, Quảng Nam.' }, { id: 'C', text: 'Bắc Cạn, Hải Dương, Hà Tĩnh, Quảng Nam.' }, { id: 'D', text: 'Bắc Giang, Hải Dương, Hà Tĩnh, Quảng Nam.' }], correctAnswer: 'D', explanation: 'Theo tài liệu ôn tập: Bắc Giang, Hải Dương, Hà Tĩnh, Quảng Nam.', points: 1 },
        { type: 'SINGLE', prompt: 'Cơ quan nào ban bố “Quân lệnh số 1”, chính thức phát lệnh Tổng khởi nghĩa trong cả nước?', options: [{ id: 'A', text: 'Ủy ban Khởi nghĩa toàn quốc.' }, { id: 'B', text: 'Ủy ban Dân tộc giải phóng Việt Nam.' }, { id: 'C', text: 'Ủy ban Dân tộc giải phóng các cấp.' }, { id: 'D', text: 'Ủy ban lâm thời khu Giải phóng.' }], correctAnswer: 'A', explanation: 'Ủy ban Khởi nghĩa toàn quốc phát Quân lệnh số 1.', points: 1 },
        { type: 'SINGLE', prompt: 'Văn kiện nào tuyên bố thành lập Nước Việt Nam Dân chủ Cộng hòa?', options: [{ id: 'A', text: 'Quân lệnh số 1.' }, { id: 'B', text: 'Tuyên ngôn Độc lập.' }, { id: 'C', text: 'Lời kêu gọi toàn quốc kháng chiến.' }, { id: 'D', text: 'Chỉ thị “Nhật – Pháp bắn nhau và hành động của chúng ta”.' }], correctAnswer: 'B', explanation: 'Tuyên ngôn Độc lập ngày 2/9/1945 tuyên bố sự ra đời của nước Việt Nam Dân chủ Cộng hòa.', points: 1 },
        { type: 'SINGLE', prompt: 'Ủy ban Dân tộc giải phóng Việt Nam do ai làm Chủ tịch?', options: [{ id: 'A', text: 'Trần Phú' }, { id: 'B', text: 'Võ Nguyên Giáp' }, { id: 'C', text: 'Hồ Chí Minh' }, { id: 'D', text: 'Phan Bội Châu' }], correctAnswer: 'C', explanation: 'Đại hội Quốc dân Tân Trào bầu Hồ Chí Minh làm Chủ tịch.', points: 1 },
      ],
    },
    {
      slug: 'biology-dna', title: 'Sinh học 12 — DNA và di truyền học', subject: 'Sinh học', grade: 12, topic: 'DNA, gene và đột biến gene', difficulty: 'EASY', durationMin: 20,
      questions: [
        { type: 'SINGLE', prompt: 'Phân tử DNA có chức năng nào sau đây?', options: [{ id: 'A', text: 'Mang, bảo quản và truyền đạt thông tin di truyền.' }, { id: 'B', text: 'Trực tiếp xúc tác các phản ứng sinh hoá trong tế bào.' }, { id: 'C', text: 'Vận chuyển amino acid tới ribosome.' }, { id: 'D', text: 'Cung cấp năng lượng trực tiếp cho hoạt động sống.' }], correctAnswer: 'A', explanation: 'DNA lưu giữ, bảo quản và truyền đạt thông tin di truyền.', points: 1 },
        { type: 'SINGLE', prompt: 'Đặc điểm cấu trúc nào giúp thông tin di truyền trong DNA được bảo quản ổn định?', options: [{ id: 'A', text: 'Cấu trúc một mạch thẳng.' }, { id: 'B', text: 'Chỉ gồm hai loại đơn phân A và T.' }, { id: 'C', text: 'Cấu trúc chuỗi xoắn kép bền vững.' }, { id: 'D', text: 'Chứa đường ribose.' }], correctAnswer: 'C', explanation: 'Hai mạch bổ sung xoắn quanh nhau tạo cấu trúc bền vững.', points: 1 },
        { type: 'SINGLE', prompt: 'Trong tái bản DNA, những cặp nucleotide nào kết hợp đặc hiệu?', options: [{ id: 'A', text: 'A – U và G – C' }, { id: 'B', text: 'A – T và G – C' }, { id: 'C', text: 'A – G và T – C' }, { id: 'D', text: 'A – C và G – T' }], correctAnswer: 'B', explanation: 'Trong DNA, A bắt cặp với T và G bắt cặp với C.', points: 1 },
      ],
    },
    {
      slug: 'physics-thermodynamics', title: 'Vật lí 12 — Cấu tạo chất và chuyển động phân tử', subject: 'Vật lí', grade: 12, topic: 'Cấu tạo chất, nhiệt học', difficulty: 'MEDIUM', durationMin: 20,
      questions: [
        { type: 'SINGLE', prompt: 'Câu nào sau đây nói về chuyển động của phân tử là không đúng?', options: [{ id: 'A', text: 'Chuyển động của phân tử là do lực tương tác phân tử gây ra.' }, { id: 'B', text: 'Các phân tử chuyển động không ngừng.' }, { id: 'C', text: 'Các phân tử chuyển động càng nhanh thì nhiệt độ càng cao.' }, { id: 'D', text: 'Các phân tử khí không dao động quanh vị trí cân bằng.' }], correctAnswer: 'A', explanation: 'Phân tử có chuyển động nhiệt ngay cả khi có thể bỏ qua tương tác trong mô hình khí lí tưởng.', points: 1 },
        { type: 'SINGLE', prompt: 'Câu nào sau đây nói về lực tương tác phân tử là không đúng?', options: [{ id: 'A', text: 'Lực phân tử chỉ đáng kể khi các phân tử ở rất gần nhau.' }, { id: 'B', text: 'Lực hút phân tử có thể lớn hơn lực đẩy phân tử.' }, { id: 'C', text: 'Lực hút phân tử không thể lớn hơn lực đẩy phân tử.' }, { id: 'D', text: 'Lực hút phân tử có thể bằng lực đẩy phân tử.' }], correctAnswer: 'C', explanation: 'Ở khoảng cách lớn hơn khoảng cách cân bằng, lực hút có thể lớn hơn lực đẩy.', points: 1 },
        { type: 'SINGLE', prompt: 'Nhiệt độ của vật càng cao thì tốc độ chuyển động nhiệt của các phân tử như thế nào?', options: [{ id: 'A', text: 'Chậm hơn.' }, { id: 'B', text: 'Không đổi.' }, { id: 'C', text: 'Bằng không.' }, { id: 'D', text: 'Nhanh hơn.' }], correctAnswer: 'D', explanation: 'Nhiệt độ càng cao, chuyển động nhiệt càng nhanh.', points: 1 },
      ],
    },
    {
      slug: 'chemistry-esters', title: 'Hóa học 12 — Ester và lipid', subject: 'Hóa học', grade: 12, topic: 'Ester, chất béo, xà phòng', difficulty: 'MEDIUM', durationMin: 20,
      questions: [
        { type: 'SINGLE', prompt: 'Ester no, đơn chức, mạch hở có công thức phân tử là', options: [{ id: 'A', text: 'CₙH₂ₙO (n ≥ 2)' }, { id: 'B', text: 'CₙH₂ₙO₂ (n ≥ 2)' }, { id: 'C', text: 'CₙHₙO₃ (n ≥ 2)' }, { id: 'D', text: 'CₙH₂ₙO₄ (n ≥ 2)' }], correctAnswer: 'B', explanation: 'Công thức chung của ester no, đơn chức, mạch hở là CₙH₂ₙO₂.', points: 1 },
        { type: 'SINGLE', prompt: 'Công thức của ethyl acetate là', options: [{ id: 'A', text: 'CH₃COOCH₃' }, { id: 'B', text: 'CH₃COOC₂H₅' }, { id: 'C', text: 'HCOOCH₃' }, { id: 'D', text: 'HCOOC₂H₅' }], correctAnswer: 'B', explanation: 'Ethyl acetate có công thức CH₃COOC₂H₅.', points: 1 },
        { type: 'SINGLE', prompt: 'Ester nào được sử dụng để điều chế thủy tinh hữu cơ?', options: [{ id: 'A', text: 'Vinyl acetate' }, { id: 'B', text: 'Methyl acrylate' }, { id: 'C', text: 'Isopropyl acetate' }, { id: 'D', text: 'Methyl methacrylate' }], correctAnswer: 'D', explanation: 'Methyl methacrylate được dùng để điều chế thủy tinh hữu cơ (PMMA).', points: 1 },
      ],
    },
    {
      slug: 'literature-poetry', title: 'Ngữ văn 12 — Đọc hiểu và nghị luận', subject: 'Ngữ văn', grade: 12, topic: 'Thơ trữ tình, nghị luận', difficulty: 'MEDIUM', durationMin: 35,
      questions: [
        { type: 'SHORT_ANSWER', prompt: 'Trong bài thơ “Giấc mơ anh lái đò” của Nguyễn Bính, hãy chỉ ra dấu hiệu nhận biết thể thơ.', correctAnswer: ['Thể thơ lục bát', 'lục bát'], explanation: 'Các dòng sáu và tám tiếng xen kẽ; tiếng cuối dòng sáu hiệp vần với tiếng thứ sáu dòng tám.', points: 1 },
        { type: 'ESSAY', prompt: 'Phân tích ý nghĩa hình ảnh con đò/con thuyền trong bài thơ “Giấc mơ anh lái đò” của Nguyễn Bính.', points: 4, explanation: 'Gợi ý theo tài liệu: con đò vừa là phương tiện mưu sinh, vừa chuyên chở tình yêu, ước mơ và nỗi buồn của anh lái đò.' },
      ],
    },
  ];

  for (const sample of sampleExams) {
    const existing = await prisma.exam.findFirst({ where: { title: sample.title, creatorId: teacher.id } });
    if (existing) continue;
    const { slug, questions, ...exam } = sample;
    await prisma.exam.create({ data: {
      ...exam, creatorId: teacher.id, status: 'PUBLISHED', visibility: 'PUBLIC', publishedAt: new Date(),
      description: 'Đề tham khảo được dựng từ tài liệu ôn tập người dùng cung cấp. Vui lòng đối chiếu bản gốc trước khi sử dụng trong kỳ kiểm tra chính thức.',
      questions: { create: questions.map((q, i) => ({ ...q, order: i })) },
    } });
  }

  // Keep the user's supplied source documents available in the seeded teacher's private upload cabinet.
  for (const filename of fs.readdirSync(sourceDir).filter(name => !name.startsWith('.'))) {
    const source = path.join(sourceDir, filename);
    if (!fs.statSync(source).isFile()) continue;
    const ext = path.extname(filename).toLowerCase();
    const existing = await prisma.document.findFirst({ where: { ownerId: teacher.id, originalName: filename } });
    if (existing) continue;
    const storedName = `${crypto.randomUUID()}${ext}`;
    const destination = path.join(uploadDir, storedName);
    fs.copyFileSync(source, destination);
    const size = fs.statSync(destination).size;
    let mimeType = ext === '.pdf' ? 'application/pdf' : ext === '.docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : ext === '.doc' ? 'application/msword' : 'application/octet-stream';
    let extractedText = null; let extractionStatus = 'PENDING';
    try {
      if (ext === '.pdf') {
        const parsed = await pdfParse(fs.readFileSync(destination));
        extractedText = (parsed.text || '').trim(); extractionStatus = extractedText.length > 40 ? 'EXTRACTED' : 'NEEDS_OCR';
      } else if (ext === '.docx') {
        const parsed = await mammoth.extractRawText({ path: destination });
        extractedText = (parsed.value || '').trim(); extractionStatus = extractedText ? 'EXTRACTED' : 'NEEDS_OCR';
      } else extractionStatus = 'NEEDS_OCR';
    } catch { extractionStatus = 'FAILED'; }
    await prisma.document.create({ data: { ownerId: teacher.id, originalName: filename, storedName, mimeType, size, extractedText, extractionStatus, isPublic: false } });
  }
  const className = 'Lớp 12A — Demo';
  let demoClass = await prisma.classroom.findFirst({ where: { teacherId: teacher.id, name: className } });
  if (!demoClass) demoClass = await prisma.classroom.create({ data: { teacherId: teacher.id, name: className, subject: 'Liên môn', grade: 12, joinCode: 'BC12A1' } });
  await prisma.classEnrollment.upsert({
    where: { classroomId_userId: { classroomId: demoClass.id, userId: users.STUDENT.id } },
    update: {}, create: { classroomId: demoClass.id, userId: users.STUDENT.id },
  });
  const demoExam = await prisma.exam.findFirst({ where: { creatorId: teacher.id, title: 'Ôn tập Tin học 12 — AI và mạng máy tính' } });
  if (demoExam) {
    const existingAssignment = await prisma.assignment.findFirst({ where: { examId: demoExam.id, classroomId: demoClass.id } });
    if (!existingAssignment) await prisma.assignment.create({ data: {
      examId: demoExam.id, classroomId: demoClass.id, teacherId: teacher.id,
      title: 'Bài luyện tập Tin học 12 — Demo', accessCode: 'CLOVER1', durationMin: 20,
      showResult: true, shuffleQuestions: true, shuffleOptions: true,
    } });
  }

  console.log('Seed hoàn tất. Tài khoản demo: admin@blackclover.local, teacher@blackclover.local, student@blackclover.local');
  console.log('Mật khẩu được đặt qua SEED_ADMIN_PASSWORD / SEED_TEACHER_PASSWORD / SEED_STUDENT_PASSWORD (mặc định Demo@123456).');
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => prisma.$disconnect());
