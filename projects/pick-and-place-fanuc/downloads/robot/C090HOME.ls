/PROG  C090HOME
/ATTR
OWNER		= MNEDITOR;
COMMENT		= "Case 90 home";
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
   1:  ! Case 90: go home ;
   2:  ! Version 0.1.0 ;
   3:  ! M-10iD/12, R-30iB Plus ;
   4:  ! Called from travel height only ;
   5:  ! (every case ends there). ;
   6:  UTOOL_NUM=1 ;
   7:  UFRAME_NUM=0 ;
   8:  GO[3:Step]=1 ;
   9:  J PR[1:Home] 100% FINE ;
  10:  R[3:Result]=1 ;
/POS
/END
