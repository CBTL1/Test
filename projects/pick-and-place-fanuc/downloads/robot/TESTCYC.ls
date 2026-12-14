/PROG  TESTCYC
/ATTR
OWNER		= MNEDITOR;
COMMENT		= "Test cycle no PLC";
PROG_SIZE	= 0;
CREATE		= DATE 26-12-14  TIME 12:00:00;
MODIFIED	= DATE 26-12-14  TIME 12:00:00;
FILE_NAME	= ;
VERSION		= 0;
LINE_COUNT	= 0;
MEMORY_SIZE	= 0;
PROTECT		= READ_WRITE;
TCD:  STACK_SIZE	= 0,
      TASK_PRIORITY	= 50,
      TIME_SLICE	= 0,
      BUSY_LAMP_OFF	= 0,
      ABORT_REQUEST	= 0,
      PAUSE_REQUEST	= 0;
DEFAULT_GROUP	= 1,*,*,*,*;
CONTROL_CODE	= 00000000 00000000;
/APPL
/MN
   1:  ! Test cycle without PLC ;
   2:  ! Version 0.1.0 ;
   3:  ! M-10iD/12, R-30iB Plus ;
   4:  ! For ROBOGUIDE and T1 tests only: ;
   5:  ! runs the cases in the order the ;
   6:  ! PLC would, red, yellow, green ;
   7:  ! each placed on the stand and ;
   8:  ! returned. Not called by PNS0001. ;
   9:  ! Simulates the gripper (R[30]=1) ;
  10:  ! and resets it at the end. ;
  11:  R[30:CBL sim gripper]=1 ;
  12:  UTOOL_NUM=1 ;
  13:  PAYLOAD[1] ;
  14:  R[1:Case]=1 ;
  15:  CALL C001INIT ;
  16:  IF R[3:Result]<>1,JMP LBL[99] ;
  17:  R[9:Test slot]=1 ;
  18:  LBL[1] ;
  19:  R[2:Param]=R[9:Test slot] ;
  20:  R[1:Case]=10 ;
  21:  CALL C010PKRK ;
  22:  IF R[3:Result]<>1,JMP LBL[99] ;
  23:  R[1:Case]=20 ;
  24:  CALL C020PLST ;
  25:  IF R[3:Result]<>1,JMP LBL[99] ;
  26:  R[1:Case]=30 ;
  27:  CALL C030PKST ;
  28:  IF R[3:Result]<>1,JMP LBL[99] ;
  29:  R[2:Param]=R[9:Test slot] ;
  30:  R[1:Case]=40 ;
  31:  CALL C040PLRK ;
  32:  IF R[3:Result]<>1,JMP LBL[99] ;
  33:  R[9:Test slot]=R[9:Test slot]+1 ;
  34:  IF R[9:Test slot]<=3,JMP LBL[1] ;
  35:  R[1:Case]=90 ;
  36:  CALL C090HOME ;
  37:  R[30:CBL sim gripper]=0 ;
  38:  MESSAGE[Test cycle done] ;
  39:  END ;
  40:  LBL[99] ;
  41:  R[30:CBL sim gripper]=0 ;
  42:  MESSAGE[Test failed: see R1 R3] ;
  43:  PAUSE ;
/POS
/END
