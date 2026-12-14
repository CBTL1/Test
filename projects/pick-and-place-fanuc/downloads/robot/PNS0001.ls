/PROG  PNS0001
/ATTR
OWNER		= MNEDITOR;
COMMENT		= "Cell main";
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
   1:  ! Pick and place cell: main ;
   2:  ! Version 0.1.0 ;
   3:  ! M-10iD/12, R-30iB Plus ;
   4:  ! PLC is master: robot waits for a ;
   5:  ! case, runs it, reports the ;
   6:  ! result. ;
   7:  UTOOL_NUM=1 ;
   8:  UFRAME_NUM=0 ;
   9:  PAYLOAD[1] ;
  10:  LBL[1] ;
  11:  CALL CASEWAIT ;
  12:  SELECT R[1:Case]=1,CALL C001INIT ;
  13:         =10,CALL C010PKRK ;
  14:         =20,CALL C020PLST ;
  15:         =30,CALL C030PKST ;
  16:         =40,CALL C040PLRK ;
  17:         =90,CALL C090HOME ;
  18:         ELSE,JMP LBL[2] ;
  19:  JMP LBL[3] ;
  20:  LBL[2] ;
  21:  ! Unknown case number ;
  22:  R[3:Result]=4 ;
  23:  LBL[3] ;
  24:  CALL CASEEND ;
  25:  JMP LBL[1] ;
/POS
/END
